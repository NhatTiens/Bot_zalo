import {Injectable, OnModuleDestroy} from '@nestjs/common';
import {PrismaClient} from '@prisma/client';
import {readConfig} from '../foundation/config';
import {pgAdapter} from './prisma-client';
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(){super({adapter:pgAdapter(readConfig(process.env).databaseUrl),log:[]});}
  async ready():Promise<boolean> {
    try {
      const rows=await this.$queryRaw<Array<{safe:boolean}>>`SELECT (NOT r.rolsuper AND NOT r.rolbypassrls AND current_user = 'tutor_app' AND to_regclass('public.memberships') IS NOT NULL AND to_regclass('public.idempotency_keys') IS NOT NULL AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='worker_jobs' AND column_name='push_state') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='worker_controls' AND column_name='push_family_id') AND (SELECT count(*)=29 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('workspaces','memberships','idempotency_keys','audit_logs','users','sessions','auth_challenges','privacy_requests','identity_audit','profiles','students','classes','class_revisions','class_status_events','calendar_rules','calendar_busy','calendar_exceptions','calendar_reservations','finance_invoices','finance_entries','finance_allocations','finance_closes','finance_packages','finance_package_uses','bot_configs','bot_decisions','tutor_applications','worker_controls','worker_jobs') AND c.relrowsecurity AND c.relforcerowsecurity AND c.relowner <> r.oid) AND (SELECT count(*)=3 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('recruitments','recruitment_applicants','recruitment_assignments') AND c.relrowsecurity AND c.relforcerowsecurity AND c.relowner <> r.oid) AND (SELECT count(*)=2 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('organization_profiles','recruitment_fee_entries') AND c.relrowsecurity AND c.relforcerowsecurity AND c.relowner <> r.oid) AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='recruitment_assignments' AND column_name='net_fee_vnd') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='recruitment_applicants' AND column_name='redacted_at') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='recruitment_applicants' AND column_name='cv_summary')) AS safe FROM pg_roles r WHERE r.rolname=current_user`;
      return rows[0]?.safe===true;
    } catch {return false;}
  }
  async onModuleDestroy(){await this.$disconnect();}
}
