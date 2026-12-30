import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { Prisma } from '@prisma/client';
import { requireAuth } from '../auth.js';
import { withTenant } from '../db.js';

export const brandKitRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // GET Brand Kit
  app.get(
    '/',
    {
      preHandler: [requireAuth('brand', 'viewer')],
      schema: {
        description: 'Get parish brand kit details, colors, fonts, and pinned logos',
        tags: ['Brand Kit'],
      },
    },
    async (request) => {
      const auth = request.auth!;
      return await withTenant(auth.orgId, async (tx) => {
        let brandKit = await tx.brandKit.findFirst({
          where: { orgId: auth.orgId, active: true },
        });

        if (!brandKit) {
          brandKit = await tx.brandKit.create({
            data: {
              orgId: auth.orgId,
              name: `${auth.parishSlug} Pääbrändi`,
              primaryColors: ['#0D2C54', '#F4B41A', '#F8F9FA'],
              fonts: [
                { name: 'Otsikot', family: 'Lora', style: 'serif' },
                { name: 'Leipäteksti', family: 'Inter', style: 'sans-serif' },
              ],
            },
          });
        }

        const brandAssets = await tx.asset.findMany({
          where: {
            orgId: auth.orgId,
            isBrandAsset: true,
            status: 'published',
          },
          include: { variants: true },
        });

        return {
          ...brandKit,
          assets: brandAssets.map((a) => ({
            ...a,
            fileSizeBytes: a.fileSizeBytes.toString(),
            previewUrl: a.variants.some((v) => v.variantType === 'thumb_320')
              ? `/api/v1/assets/${a.id}/preview`
              : null,
            variants: a.variants.map((v) => ({
              ...v,
              fileSizeBytes: v.fileSizeBytes.toString(),
            })),
          })),
        };
      });
    },
  );

  // PUT Brand Kit (Update colors, guidelines, fonts)
  app.put(
    '/',
    {
      preHandler: [requireAuth('brand', 'editor')],
      schema: {
        description: 'Update parish brand kit colors, guidelines, and typography',
        tags: ['Brand Kit'],
        body: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            primaryColors: { type: 'array', items: { type: 'string' } },
            fonts: { type: 'array', items: { type: 'object', additionalProperties: true } },
            guidelines: { type: 'string' },
          },
        },
      },
    },
    async (request) => {
      const auth = request.auth!;
      const body = request.body as {
        name?: string;
        primaryColors?: string[];
        fonts?: unknown[];
        guidelines?: string;
      };

      return await withTenant(auth.orgId, async (tx) => {
        let brandKit = await tx.brandKit.findFirst({
          where: { orgId: auth.orgId, active: true },
        });

        if (!brandKit) {
          brandKit = await tx.brandKit.create({
            data: {
              orgId: auth.orgId,
              name: body.name || `${auth.parishSlug} Pääbrändi`,
              primaryColors: body.primaryColors || ['#0D2C54', '#F4B41A', '#F8F9FA'],
              fonts: (body.fonts as unknown as Prisma.InputJsonValue) || [],
              guidelines: body.guidelines || null,
            },
          });
        } else {
          brandKit = await tx.brandKit.update({
            where: { id: brandKit.id },
            data: {
              name: body.name ?? brandKit.name,
              primaryColors: body.primaryColors ?? brandKit.primaryColors,
              fonts: (body.fonts as unknown as Prisma.InputJsonValue) ?? brandKit.fonts,
              guidelines: body.guidelines ?? brandKit.guidelines,
            },
          });
        }

        return brandKit;
      });
    },
  );
};
