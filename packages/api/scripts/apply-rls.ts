import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const statements = [
    `ALTER TABLE "notification_hooks" ENABLE ROW LEVEL SECURITY`,
    `ALTER TABLE "notification_hooks" FORCE ROW LEVEL SECURITY`,
    `ALTER TABLE "notification_deliveries" ENABLE ROW LEVEL SECURITY`,
    `ALTER TABLE "notification_deliveries" FORCE ROW LEVEL SECURITY`,
    `DROP POLICY IF EXISTS hooks_tenant_isolation ON "notification_hooks"`,
    `CREATE POLICY hooks_tenant_isolation ON "notification_hooks" FOR ALL USING ("org_id" = get_current_org_id()) WITH CHECK ("org_id" = get_current_org_id())`,
    `DROP POLICY IF EXISTS deliveries_tenant_isolation ON "notification_deliveries"`,
    `CREATE POLICY deliveries_tenant_isolation ON "notification_deliveries" FOR ALL USING ("org_id" = get_current_org_id()) WITH CHECK ("org_id" = get_current_org_id())`,
    `GRANT ALL ON "notification_hooks" TO valopankki_app`,
    `GRANT ALL ON "notification_deliveries" TO valopankki_app`,
  ];

  for (const sql of statements) {
    await prisma.$executeRawUnsafe(sql);
  }

  console.log(
    'RLS policies applied to notification_hooks and notification_deliveries successfully.',
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
