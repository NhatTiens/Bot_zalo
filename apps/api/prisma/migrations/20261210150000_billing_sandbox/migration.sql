BEGIN;
-- No real payments. Only the offline synthetic migrator can settle an order.
CREATE SCHEMA ops_billing;
REVOKE ALL ON SCHEMA ops_billing FROM PUBLIC;
CREATE TABLE ops_billing.prices (
 plan text NOT NULL CHECK(plan IN ('TUTOR_PRO','INTERMEDIARY','CENTER')),
 days integer NOT NULL CHECK(days IN (30,365)),
 amount_vnd integer NOT NULL CHECK(amount_vnd BETWEEN 1 AND 100000000),
 version integer NOT NULL CHECK(version>0), enabled boolean NOT NULL,
 PRIMARY KEY(plan,days)
);
CREATE TABLE ops_billing.orders (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE RESTRICT,
 request_id uuid NOT NULL,
 created_by uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 plan text NOT NULL CHECK(plan IN ('TUTOR_PRO','INTERMEDIARY','CENTER')),
 days integer NOT NULL CHECK(days IN (30,365)),
 amount_vnd integer NOT NULL CHECK(amount_vnd BETWEEN 1 AND 100000000),
 price_version integer NOT NULL CHECK(price_version>0),
 base_version integer NOT NULL CHECK(base_version>=0 AND base_version<2147483647),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamp GENERATED ALWAYS AS (created_at AT TIME ZONE 'UTC' + interval '30 minutes') STORED,
 settlement_id uuid UNIQUE,
 settled_at timestamptz,
 entitlement_version integer,
 entitlement_expires_at timestamptz,
 PRIMARY KEY(workspace_id,request_id),
 CHECK((settlement_id IS NULL AND settled_at IS NULL AND entitlement_version IS NULL AND entitlement_expires_at IS NULL) OR (settlement_id IS NOT NULL AND settled_at IS NOT NULL AND entitlement_version IS NOT NULL AND entitlement_expires_at IS NOT NULL AND entitlement_version=base_version+1 AND entitlement_expires_at>settled_at))
);
-- expires_at is a UTC timestamp without timezone; comparisons explicitly use UTC.
ALTER TABLE ops_billing.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops_billing.orders FORCE ROW LEVEL SECURITY;
CREATE POLICY billing_read ON ops_billing.orders FOR SELECT TO tutor_app USING(workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND created_by=nullif(current_setting('app.user_id',true),'')::uuid);
CREATE POLICY billing_create ON ops_billing.orders FOR INSERT TO tutor_app WITH CHECK(
 workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND created_by=nullif(current_setting('app.user_id',true),'')::uuid
 AND settlement_id IS NULL AND settled_at IS NULL AND entitlement_version IS NULL AND entitlement_expires_at IS NULL
 AND EXISTS(SELECT 1 FROM public.workspaces w JOIN public.memberships m ON m.workspace_id=w.id WHERE w.id=orders.workspace_id AND w.owner_user_id=orders.created_by AND w.status='ACTIVE' AND m.user_id=orders.created_by AND m.role='OWNER' AND m.status='ACTIVE' AND ((w.kind='PERSONAL' AND orders.plan='TUTOR_PRO') OR (w.kind='ORG' AND orders.plan IN ('INTERMEDIARY','CENTER'))))
 AND EXISTS(SELECT 1 FROM ops_billing.prices p WHERE p.plan=orders.plan AND p.days=orders.days AND p.enabled AND p.version=orders.price_version AND p.amount_vnd=orders.amount_vnd)
 AND base_version=(SELECT coalesce(max(e.version),0) FROM ops_subscription.events e WHERE e.workspace_id=orders.workspace_id)
);
REVOKE ALL ON ops_billing.prices,ops_billing.orders FROM PUBLIC;
GRANT USAGE ON SCHEMA ops_billing TO tutor_app;
GRANT SELECT ON ops_billing.prices,ops_billing.orders TO tutor_app;
GRANT INSERT(workspace_id,request_id,created_by,plan,days,amount_vnd,price_version,base_version) ON ops_billing.orders TO tutor_app;
CREATE FUNCTION ops_billing.simulate_settlement(p_workspace uuid,p_order uuid,p_settlement uuid,p_amount integer) RETURNS integer
 LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE o ops_billing.orders%ROWTYPE; e ops_subscription.events%ROWTYPE; owner_id uuid; k text; stamp timestamptz; ending timestamptz; v integer;
BEGIN
 IF session_user<>'tutor_migrator' OR current_database() NOT IN ('tutor_test','tutor_dev') THEN RAISE EXCEPTION 'Synthetic offline migrator only' USING ERRCODE='42501'; END IF;
 IF p_workspace IS NULL OR p_order IS NULL OR p_settlement IS NULL OR p_amount IS NULL OR p_amount<1 THEN RAISE EXCEPTION 'Invalid settlement' USING ERRCODE='22023'; END IF;
 SELECT created_by INTO STRICT owner_id FROM ops_billing.orders WHERE workspace_id=p_workspace AND request_id=p_order;
 PERFORM 1 FROM public.users WHERE id=owner_id AND status='ACTIVE' AND verified_at IS NOT NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Owner inactive' USING ERRCODE='55000'; END IF;
 SELECT kind INTO k FROM public.workspaces WHERE id=p_workspace AND owner_user_id=owner_id AND status='ACTIVE' FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.memberships WHERE workspace_id=p_workspace AND user_id=owner_id AND role='OWNER' AND status='ACTIVE') THEN RAISE EXCEPTION 'Workspace inactive' USING ERRCODE='55000'; END IF;
 SELECT * INTO STRICT o FROM ops_billing.orders WHERE workspace_id=p_workspace AND request_id=p_order FOR UPDATE;
 IF o.amount_vnd<>p_amount THEN RAISE EXCEPTION 'Amount mismatch' USING ERRCODE='22023'; END IF;
 IF o.settlement_id IS NOT NULL THEN
   IF o.settlement_id=p_settlement THEN RETURN o.entitlement_version; END IF;
   RAISE EXCEPTION 'Already settled' USING ERRCODE='55000';
 END IF;
 stamp:=clock_timestamp();
 IF o.expires_at<=(stamp AT TIME ZONE 'UTC') THEN RAISE EXCEPTION 'Order expired' USING ERRCODE='55000'; END IF;
 IF (k='PERSONAL' AND o.plan<>'TUTOR_PRO') OR (k='ORG' AND o.plan NOT IN ('INTERMEDIARY','CENTER')) THEN RAISE EXCEPTION 'Plan incompatible' USING ERRCODE='22023'; END IF;
 SELECT * INTO e FROM ops_subscription.events WHERE workspace_id=p_workspace ORDER BY version DESC LIMIT 1;
 v:=coalesce(e.version,0);
 IF v<>o.base_version THEN RAISE EXCEPTION 'Entitlement changed; new quote required' USING ERRCODE='55000'; END IF;
 IF e.expires_at>stamp AND e.plan<>o.plan THEN RAISE EXCEPTION 'Active plan change not supported' USING ERRCODE='55000'; END IF;
 ending:=greatest(stamp,coalesce(e.expires_at,stamp))+o.days*interval '24 hours';
 IF ending>stamp+interval '8784 hours' THEN RAISE EXCEPTION 'Renewal exceeds 366 day cap' USING ERRCODE='55000'; END IF;
 INSERT INTO ops_subscription.events(workspace_id,version,request_id,plan,enforce,changed_at,expires_at,reason)
 VALUES(p_workspace,v+1,p_settlement,o.plan,true,stamp,ending,'MANUAL_GRANT');
 UPDATE ops_billing.orders SET settlement_id=p_settlement,settled_at=stamp,entitlement_version=v+1,entitlement_expires_at=ending WHERE workspace_id=p_workspace AND request_id=p_order;
 RETURN v+1;
END $$;
REVOKE ALL ON FUNCTION ops_billing.simulate_settlement(uuid,uuid,uuid,integer) FROM PUBLIC;
COMMIT;
