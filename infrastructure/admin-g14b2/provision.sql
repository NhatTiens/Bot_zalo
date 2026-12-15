-- Opt-in synthetic billing administration. Fresh tutor_test only.
BEGIN;
DO $$ BEGIN IF current_database()<>'tutor_test' OR session_user<>'tutor_migrator' THEN RAISE EXCEPTION 'Synthetic test only'; END IF; END $$;
CREATE ROLE tutor_billing_scope NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION;
CREATE ROLE tutor_billing_admin NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION;
ALTER ROLE tutor_billing_admin SET statement_timeout='5s';
CREATE SCHEMA ops_billing_admin;
REVOKE ALL ON SCHEMA ops_billing_admin FROM PUBLIC;
GRANT USAGE,CREATE ON SCHEMA ops_billing_admin TO tutor_billing_scope;
GRANT USAGE ON SCHEMA ops_billing_admin TO tutor_billing_admin;
GRANT USAGE ON SCHEMA ops_billing TO tutor_billing_scope;
GRANT SELECT,INSERT,UPDATE(amount_vnd,enabled,version) ON ops_billing.prices TO tutor_billing_scope;
GRANT SELECT(workspace_id,request_id,plan,days,amount_vnd,price_version,base_version,created_at,expires_at,settlement_id,settled_at,entitlement_version,entitlement_expires_at) ON ops_billing.orders TO tutor_billing_scope;
CREATE POLICY billing_ops_report ON ops_billing.orders FOR SELECT TO tutor_billing_scope USING(true);
CREATE TABLE ops_billing_admin.price_events (
 request_id uuid PRIMARY KEY, actor text NOT NULL CHECK(actor ~ '^[a-z][a-z0-9_-]{2,31}$'),
 plan text NOT NULL, days integer NOT NULL, old_version integer NOT NULL, new_version integer NOT NULL,
 amount_vnd integer NOT NULL, enabled boolean NOT NULL, at timestamptz NOT NULL DEFAULT clock_timestamp());
GRANT SELECT,INSERT ON ops_billing_admin.price_events TO tutor_billing_scope;
CREATE FUNCTION ops_billing_admin.set_price(p_request uuid,p_actor text,p_plan text,p_days integer,p_amount integer,p_version integer,p_enabled boolean) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE v integer;
BEGIN
 IF session_user<>'tutor_billing_admin' OR current_database()<>'tutor_test' THEN RAISE EXCEPTION 'denied' USING ERRCODE='42501'; END IF;
 IF p_request IS NULL OR p_actor IS NULL OR p_actor !~ '^[a-z][a-z0-9_-]{2,31}$' OR p_plan IS NULL OR p_plan NOT IN ('TUTOR_PRO','INTERMEDIARY','CENTER') OR p_days IS NULL OR p_days NOT IN (30,365) OR p_amount IS NULL OR p_amount NOT BETWEEN 1 AND 100000000 OR p_version IS NULL OR p_version NOT BETWEEN 0 AND 2147483646 OR p_enabled IS NULL THEN RAISE EXCEPTION 'invalid' USING ERRCODE='22023'; END IF;
 IF p_version=0 THEN
 INSERT INTO ops_billing.prices(plan,days,amount_vnd,version,enabled) VALUES(p_plan,p_days,p_amount,1,p_enabled) ON CONFLICT DO NOTHING RETURNING version INTO v;
 ELSE
 UPDATE ops_billing.prices SET amount_vnd=p_amount,enabled=p_enabled,version=version+1 WHERE plan=p_plan AND days=p_days AND version=p_version RETURNING version INTO v;
 END IF;
 IF v IS NULL THEN RAISE EXCEPTION 'price version conflict' USING ERRCODE='55000'; END IF;
 INSERT INTO ops_billing_admin.price_events(request_id,actor,plan,days,old_version,new_version,amount_vnd,enabled) VALUES(p_request,p_actor,p_plan,p_days,p_version,v,p_amount,p_enabled);
 RETURN jsonb_build_object('version',v,'simulationOnly',true);
END $$;
CREATE FUNCTION ops_billing_admin.snapshot(p_month text) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE lo timestamptz; hi timestamptz; m date;
BEGIN
 IF p_month IS NULL OR p_month !~ '^(20[0-9]{2})-(0[1-9]|1[0-2])$' THEN RAISE EXCEPTION 'invalid month' USING ERRCODE='22023'; END IF;
 m:=(p_month||'-01')::date; lo:=m::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'; hi:=(m+interval '1 month') AT TIME ZONE 'Asia/Ho_Chi_Minh';
 RETURN jsonb_build_object('simulationOnly',true,'month',p_month,'timezone','Asia/Ho_Chi_Minh',
 'prices',(SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.plan,p.days),'[]'::jsonb) FROM ops_billing.prices p),
 'settledByPlan',(SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.plan),'[]'::jsonb) FROM (SELECT plan,count(*)::text AS count,sum(amount_vnd)::text AS amount_vnd FROM ops_billing.orders WHERE settled_at>=lo AND settled_at<hi GROUP BY plan) s),
 'ordersCreated',(SELECT count(*)::text FROM ops_billing.orders WHERE created_at>=lo AND created_at<hi),
 'pendingNow',(SELECT count(*)::text FROM ops_billing.orders WHERE settlement_id IS NULL AND expires_at>(now() AT TIME ZONE 'UTC')),
 'expiredNow',(SELECT count(*)::text FROM ops_billing.orders WHERE settlement_id IS NULL AND expires_at<=(now() AT TIME ZONE 'UTC')),
 'recentPriceEvents',(SELECT coalesce(jsonb_agg(to_jsonb(e) ORDER BY e.at DESC),'[]'::jsonb) FROM (SELECT request_id,actor,plan,days,old_version,new_version,amount_vnd,enabled,at FROM ops_billing_admin.price_events ORDER BY at DESC LIMIT 50) e));
END $$;
CREATE FUNCTION ops_billing_admin.lookup(p_workspace uuid,p_order uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('simulationOnly',true,'workspaceId',workspace_id,'requestId',request_id,'plan',plan,'days',days,'amountVnd',amount_vnd,'priceVersion',price_version,'createdAt',created_at,'settledAt',settled_at,'settlementId',settlement_id,'entitlementVersion',entitlement_version,'entitlementExpiresAt',entitlement_expires_at,'status',CASE WHEN settlement_id IS NOT NULL THEN 'SIMULATED' WHEN expires_at<=(now() AT TIME ZONE 'UTC') THEN 'EXPIRED' ELSE 'PENDING' END) FROM ops_billing.orders WHERE workspace_id=p_workspace AND request_id=p_order;
$$;
ALTER FUNCTION ops_billing_admin.set_price(uuid,text,text,integer,integer,integer,boolean) OWNER TO tutor_billing_scope;
ALTER FUNCTION ops_billing_admin.snapshot(text) OWNER TO tutor_billing_scope;
ALTER FUNCTION ops_billing_admin.lookup(uuid,uuid) OWNER TO tutor_billing_scope;
REVOKE CREATE ON SCHEMA ops_billing_admin FROM tutor_billing_scope;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA ops_billing_admin FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ops_billing_admin.set_price(uuid,text,text,integer,integer,integer,boolean),ops_billing_admin.snapshot(text),ops_billing_admin.lookup(uuid,uuid) TO tutor_billing_admin;
COMMIT;
