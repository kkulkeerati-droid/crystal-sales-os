import { STAGE_LABELS } from '@/lib/formatters';
import { selectPendingCrmDrafts } from '@/lib/selectors';
import type {
  BantFlags,
  CrmDraft,
  CrmDraftFieldChange,
  Deal,
} from '@/lib/types';

export interface EnrichedPendingDraft {
  draft: CrmDraft;
  deal: Deal | null;
  companyName: string;
}

export function formatBantFlagsSummary(bant?: Partial<BantFlags>): string {
  if (!bant) return '-';
  const parts = [
    `B(งบ): ${bant.budget ? 'ผ่าน' : 'รอ'}`,
    `A(อำนาจ): ${bant.authority ? 'ผ่าน' : 'รอ'}`,
    `N(ปัญหา): ${bant.need ? 'ผ่าน' : 'รอ'}`,
    `T(เวลา): ${bant.timeline ? 'ผ่าน' : 'รอ'}`,
  ];
  return parts.join(' · ');
}

export function buildCompleteDraftChanges(
  draft: CrmDraft,
  deal?: Deal | null
): CrmDraftFieldChange[] {
  const existingFields = new Set(draft.changes.map((c) => c.field));
  const out: CrmDraftFieldChange[] = [...draft.changes];

  if (!existingFields.has('stage') && draft.suggestedStage) {
    out.push({
      field: 'stage',
      label: 'ขั้นดีล (Stage)',
      before: deal ? STAGE_LABELS[deal.stage] : 'ยังไม่มีข้อมูล',
      after: STAGE_LABELS[draft.suggestedStage],
    });
  }

  if (!existingFields.has('temp') && draft.suggestedTemp) {
    out.push({
      field: 'temp',
      label: 'ระดับความพร้อม (Temp)',
      before: deal ? deal.temp.toUpperCase() : '-',
      after: draft.suggestedTemp.toUpperCase(),
    });
  }

  if (!existingFields.has('nextFollowUpDate') && draft.suggestedNextFollowUpDate) {
    out.push({
      field: 'nextFollowUpDate',
      label: 'วันติดตามถัดไป',
      before: deal?.nextFollowUpDate || '-',
      after: draft.suggestedNextFollowUpDate,
    });
  }

  if (!existingFields.has('painPoints') && draft.suggestedPainPoints?.length) {
    out.push({
      field: 'painPoints',
      label: 'Pain Points',
      before: deal?.painPoints?.join('; ') || '-',
      after: draft.suggestedPainPoints.join('; '),
    });
  }

  if (!existingFields.has('objection') && draft.suggestedObjection) {
    out.push({
      field: 'objection',
      label: 'ข้อโต้แย้งหลัก',
      before: deal?.objection || '-',
      after: draft.suggestedObjection,
    });
  }

  if (!existingFields.has('bant') && draft.suggestedBant) {
    out.push({
      field: 'bant',
      label: 'BANT Qualification',
      before: formatBantFlagsSummary(deal?.bant),
      after: formatBantFlagsSummary({
        budget: draft.suggestedBant.budget ?? deal?.bant?.budget ?? false,
        authority:
          draft.suggestedBant.authority ?? deal?.bant?.authority ?? false,
        need: draft.suggestedBant.need ?? deal?.bant?.need ?? false,
        timeline: draft.suggestedBant.timeline ?? deal?.bant?.timeline ?? false,
      }),
    });
  }

  if (!existingFields.has('notes') && draft.suggestedNotes) {
    out.push({
      field: 'notes',
      label: 'สรุปบันทึกประชุม (Summary / Notes)',
      before: deal?.notes?.trim() ? deal.notes.slice(0, 100) : '-',
      after: draft.suggestedNotes.slice(0, 140),
    });
  }

  return out;
}

export function summarizePendingCrmDrafts(
  drafts: CrmDraft[],
  deals: Deal[]
): {
  pendingCount: number;
  items: EnrichedPendingDraft[];
  byDealId: Map<string, CrmDraft[]>;
} {
  const dealMap = new Map(deals.map((d) => [d.id, d]));
  const pending = selectPendingCrmDrafts(drafts);
  const byDealId = new Map<string, CrmDraft[]>();
  const items: EnrichedPendingDraft[] = [];

  for (const draft of pending) {
    const deal = dealMap.get(draft.dealId) ?? null;
    items.push({
      draft,
      deal,
      companyName: deal?.company ?? `ดีล ${draft.dealId}`,
    });
    const list = byDealId.get(draft.dealId) ?? [];
    list.push(draft);
    byDealId.set(draft.dealId, list);
  }

  return {
    pendingCount: pending.length,
    items,
    byDealId,
  };
}
