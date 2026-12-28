#!/usr/bin/env node
import { withTenant } from './db.js';
import { PLATFORM_TOOLS_OFF_MESSAGE, platformPrisma } from './platformDb.js';
import type { PrismaClient } from '@prisma/client';

/** The platform client for the admin commands. Exits with a clear message when it is off. */
function platform(): PrismaClient {
  const client = platformPrisma();
  if (!client) {
    console.error(PLATFORM_TOOLS_OFF_MESSAGE);
    process.exit(1);
  }
  return client;
}
import { isAllowedParishSlug } from './auth.js';
import { dispatchNotification, type NotificationEvent } from './notifications/dispatcher.js';

function printHelp() {
  console.log(`
Valopankki Superuser & Tenant Control CLI
Usage: pnpm admin <command> [options]

Commands:
  tenant list                      List all parish organizations (tenants)
  tenant create <name> <slug>      Create a new parish organization tenant
  tenant info <slug>               View detailed tenant info and statistics
  tenant delete <slug>             Delete a parish organization tenant
  
  notify list <slug>               List active notification webhooks for tenant
  notify add <slug>                Add notification webhook
    --name <name>                  Friendly name (e.g. "Viestintätiimi Slack")
    --url <url>                    Webhook URL (Slack, Discord, or generic HTTP)
    --events <events>              Comma-separated: asset.created,asset.updated,asset.deleted,asset.used (or *)
    --secret <secret>              Optional HMAC signing secret
  notify test <slug>               Trigger a test notification event
    [--event <event>]              Event type (default: asset.used)
  notify deliveries <slug>         View recent delivery attempts and status codes

Examples:
  pnpm admin tenant list
  pnpm admin tenant create "Hyvinkään seurakunta" hyvinkaa
  pnpm admin notify add riihimaki --name "Slack Alerts" --url "https://hooks.slack.com/services/..."
  pnpm admin notify test riihimaki --event asset.used
`);
}

async function main() {
  const args = process.argv.slice(2);
  const command = args[0];
  const subcommand = args[1];

  if (!command || command === '--help' || command === '-h' || command === 'help') {
    printHelp();
    return;
  }

  // --- TENANT COMMANDS ---
  if (command === 'tenant') {
    if (subcommand === 'list') {
      const orgs = await platform().organization.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          _count: {
            select: {
              assets: true,
              members: true,
              usageLogs: true,
              notificationHooks: true,
            },
          },
        },
      });

      console.log(`\nFound ${orgs.length} organization(s):\n`);
      console.log(
        'Slug'.padEnd(16) +
          'Name'.padEnd(30) +
          'Assets'.padEnd(10) +
          'Hooks'.padEnd(8) +
          'Usages'.padEnd(10) +
          'Created',
      );
      console.log('='.repeat(86));

      for (const org of orgs) {
        console.log(
          org.slug.padEnd(16) +
            org.name.padEnd(30) +
            String(org._count.assets).padEnd(10) +
            String(org._count.notificationHooks).padEnd(8) +
            String(org._count.usageLogs).padEnd(10) +
            org.createdAt.toISOString().slice(0, 10),
        );
      }
      console.log();
      return;
    }

    if (subcommand === 'create') {
      const name = args[2];
      const slug = args[3];

      if (!name || !slug) {
        console.error(
          'Error: name and slug are required. e.g.: pnpm admin tenant create "Nimi" slug',
        );
        process.exit(1);
      }

      const cleanSlug = slug
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9_-]/g, '-');
      if (!isAllowedParishSlug(cleanSlug)) {
        console.error(`Error: '${cleanSlug}' is reserved and cannot be a parish slug.`);
        process.exit(1);
      }
      const existing = await platform().organization.findUnique({ where: { slug: cleanSlug } });
      if (existing) {
        console.error(`Error: Organization '${cleanSlug}' already exists.`);
        process.exit(1);
      }

      const org = await platform().organization.create({
        data: {
          name: name.trim(),
          slug: cleanSlug,
        },
      });

      // Default BrandKit
      await withTenant(
        org.id,
        async (tx) => {
          await tx.brandKit.create({
            data: {
              orgId: org.id,
              name: `${org.name} Pääbrändi`,
              primaryColors: ['#0D2C54', '#F4B41A', '#F8F9FA'],
              fonts: [
                { name: 'Cinzel', role: 'heading' },
                { name: 'Inter', role: 'body' },
              ],
              guidelines:
                'Käytä virallisia seurakuntavärejä ja suojattuja logoja kaikessa viestinnässä.',
            },
          });
        },
        platform(),
      );

      console.log(
        `Successfully created organization '${org.name}' (slug: ${org.slug}, id: ${org.id})`,
      );
      return;
    }

    if (subcommand === 'info') {
      const slug = args[2];
      if (!slug) {
        console.error('Error: slug is required. e.g.: pnpm admin tenant info riihimaki');
        process.exit(1);
      }

      const org = await platform().organization.findUnique({
        where: { slug: slug.toLowerCase() },
        include: {
          brandKits: true,
          notificationHooks: true,
          _count: {
            select: {
              assets: true,
              members: true,
              usageLogs: true,
              notificationHooks: true,
            },
          },
        },
      });

      if (!org) {
        console.error(`Error: Organization '${slug}' not found.`);
        process.exit(1);
      }

      const storageAgg = await platform().asset.aggregate({
        where: { orgId: org.id },
        _sum: { fileSizeBytes: true },
      });

      console.log(`\n--- Organization: ${org.name} (${org.slug}) ---`);
      console.log(`ID:           ${org.id}`);
      console.log(`Assets:       ${org._count.assets}`);
      console.log(
        `Storage:      ${(Number(storageAgg._sum.fileSizeBytes || 0) / (1024 * 1024)).toFixed(2)} MB`,
      );
      console.log(`Members:      ${org._count.members}`);
      console.log(`Asset Usages: ${org._count.usageLogs}`);
      console.log(`Webhooks:     ${org._count.notificationHooks}`);
      console.log(`Created:      ${org.createdAt.toISOString()}`);
      if (org.brandKits.length > 0) {
        console.log(`Brand Colors: ${org.brandKits[0]?.primaryColors.join(', ')}`);
      }
      console.log();
      return;
    }

    if (subcommand === 'delete') {
      const slug = args[2];
      if (!slug) {
        console.error('Error: slug is required. e.g.: pnpm admin tenant delete slug');
        process.exit(1);
      }

      const org = await platform().organization.findUnique({ where: { slug: slug.toLowerCase() } });
      if (!org) {
        console.error(`Error: Organization '${slug}' not found.`);
        process.exit(1);
      }

      await platform().organization.delete({ where: { id: org.id } });
      console.log(`Successfully deleted organization '${slug}' (${org.id}).`);
      return;
    }
  }

  // --- NOTIFY COMMANDS ---
  if (command === 'notify') {
    if (subcommand === 'list') {
      const slug = args[2];
      const org = slug
        ? await platform().organization.findUnique({ where: { slug: slug.toLowerCase() } })
        : null;

      const where = org ? { orgId: org.id } : {};
      const hooks = await platform().notificationHook.findMany({
        where,
        include: {
          organization: { select: { slug: true } },
          _count: { select: { deliveries: true } },
        },
        orderBy: { createdAt: 'desc' },
      });

      console.log(`\nActive notification hooks (${hooks.length}):\n`);
      console.log(
        'ID'.padEnd(38) +
          'Parish'.padEnd(14) +
          'Name'.padEnd(24) +
          'Status'.padEnd(10) +
          'Deliveries'.padEnd(12) +
          'Events',
      );
      console.log('='.repeat(100));

      for (const h of hooks) {
        console.log(
          h.id.padEnd(38) +
            h.organization.slug.padEnd(14) +
            h.name.padEnd(24) +
            (h.active ? 'ACTIVE' : 'DISABLED').padEnd(10) +
            String(h._count.deliveries).padEnd(12) +
            h.events.join(', '),
        );
        console.log(`  -> URL: ${h.url}`);
      }
      console.log();
      return;
    }

    if (subcommand === 'add') {
      const slug = args[2];
      if (!slug) {
        console.error(
          'Error: parish slug required. e.g. pnpm admin notify add riihimaki --name "Slack" --url "..."',
        );
        process.exit(1);
      }

      const org = await platform().organization.findUnique({ where: { slug: slug.toLowerCase() } });
      if (!org) {
        console.error(`Error: Organization '${slug}' not found.`);
        process.exit(1);
      }

      // Parse flags
      let name = 'Webhook Alert';
      let url = '';
      let events = ['asset.created', 'asset.updated', 'asset.deleted', 'asset.used'];
      let secret: string | undefined;

      for (let i = 3; i < args.length; i++) {
        if (args[i] === '--name' && args[i + 1]) name = args[++i]!;
        if (args[i] === '--url' && args[i + 1]) url = args[++i]!;
        if (args[i] === '--events' && args[i + 1])
          events = args[++i]!.split(',').map((e) => e.trim());
        if (args[i] === '--secret' && args[i + 1]) secret = args[++i]!;
      }

      if (!url) {
        console.error('Error: --url is required.');
        process.exit(1);
      }

      const hook = await platform().notificationHook.create({
        data: {
          orgId: org.id,
          name,
          url,
          events,
          secret: secret || null,
        },
      });

      console.log(
        `Created notification hook '${hook.name}' (id: ${hook.id}) for parish ${org.slug}`,
      );
      return;
    }

    if (subcommand === 'test') {
      const slug = args[2];
      if (!slug) {
        console.error('Error: parish slug required. e.g. pnpm admin notify test riihimaki');
        process.exit(1);
      }

      const org = await platform().organization.findUnique({ where: { slug: slug.toLowerCase() } });
      if (!org) {
        console.error(`Error: Organization '${slug}' not found.`);
        process.exit(1);
      }

      let event: NotificationEvent = 'asset.used';
      for (let i = 3; i < args.length; i++) {
        if (args[i] === '--event' && args[i + 1]) {
          event = args[++i] as NotificationEvent;
        }
      }

      console.log(`Dispatching test event '${event}' for parish ${org.slug}...`);
      const results = await dispatchNotification(org.id, event, {
        asset: {
          id: 'test-cli-asset-01',
          title: 'Riihimäen kirkko kesällä (Testi)',
          format: 'png',
          kind: 'photo',
          fileName: 'kirkko-kesa.png',
          fileSizeBytes: 1048576,
          tags: ['testi', 'kesä', 'cli'],
        },
        context: {
          channel: 'cli_test',
          canvaDesignTitle: 'Seurakuntalehti 2026 / Koekäyttö',
        },
      });

      if (results.length === 0) {
        console.log(
          `No active hooks found listening for '${event}' in parish ${org.slug}. Add one with:`,
        );
        console.log(`  pnpm admin notify add ${org.slug} --name "Slack" --url "..."`);
      } else {
        console.log(`Dispatched to ${results.length} hook(s):`);
        for (const r of results) {
          const status = r.success ? `SUCCESS (HTTP ${r.statusCode})` : `FAILED (${r.error})`;
          console.log(`  - [${r.name}] -> ${status}`);
        }
      }
      return;
    }

    if (subcommand === 'deliveries') {
      const slug = args[2];
      if (!slug) {
        console.error('Error: parish slug required. e.g. pnpm admin notify deliveries riihimaki');
        process.exit(1);
      }

      const org = await platform().organization.findUnique({ where: { slug: slug.toLowerCase() } });
      if (!org) {
        console.error(`Error: Organization '${slug}' not found.`);
        process.exit(1);
      }

      const deliveries = await platform().notificationDelivery.findMany({
        where: { orgId: org.id },
        orderBy: { createdAt: 'desc' },
        take: 20,
        include: {
          hook: { select: { name: true, url: true } },
        },
      });

      console.log(`\nRecent deliveries for ${org.slug} (${deliveries.length}):\n`);
      for (const d of deliveries) {
        const mark = d.success ? '✔' : '✖';
        console.log(
          `${mark} [${d.createdAt.toISOString()}] Event: ${d.event.padEnd(14)} Hook: ${d.hook.name.padEnd(20)} HTTP: ${d.statusCode || '-'} Error: ${d.error || 'none'}`,
        );
      }
      console.log();
      return;
    }
  }

  printHelp();
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => platformPrisma()?.$disconnect());
