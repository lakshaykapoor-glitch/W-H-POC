import { type FileVersion, type SourceFile } from '@wh/contracts';

export type StageKey = 'sources' | 'data' | 'story' | 'deck' | 'delivery';
/** ✓ done · ● in progress · amber ● needs you · ○ not started (UI_UX_GUIDELINES §3). */
export type StageState = 'done' | 'active' | 'attention' | 'todo' | 'unavailable';

export interface Stage {
  key: StageKey;
  label: string;
  state: StageState;
  detail: string;
}

const PROCESSING: FileVersion['status'][] = ['uploaded', 'scanned'];
const FAILED: FileVersion['status'][] = ['failed', 'rejected'];

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The version users work with: the newest version of each source file. */
export function currentVersions(files: readonly SourceFile[]): FileVersion[] {
  return files.flatMap((file) => (file.versions[0] ? [file.versions[0]] : []));
}

/**
 * Pipeline stages for an opportunity, derived only from what the API reports. Stages that
 * later milestones deliver (Story, Deck, Delivery) are shown but not reachable yet.
 */
export function derivePipeline(files: readonly SourceFile[]): Stage[] {
  const current = currentVersions(files);
  const processing = current.filter((v) => PROCESSING.includes(v.status)).length;
  const failed = current.filter((v) => FAILED.includes(v.status)).length;
  const extracted = current.filter((v) => v.status === 'extracted');

  let sources: Stage;
  if (current.length === 0) {
    sources = { key: 'sources', label: 'Sources', state: 'todo', detail: 'Add a workbook' };
  } else if (processing > 0) {
    sources = {
      key: 'sources',
      label: 'Sources',
      state: 'active',
      detail: `Processing ${processing} of ${current.length}`,
    };
  } else if (failed > 0) {
    sources = {
      key: 'sources',
      label: 'Sources',
      state: 'attention',
      detail: `${plural(failed, 'file')} could not be read`,
    };
  } else {
    sources = {
      key: 'sources',
      label: 'Sources',
      state: 'done',
      detail: plural(current.length, 'workbook'),
    };
  }

  const blocking = extracted.reduce((sum, v) => sum + v.issueCounts.blocking, 0);
  const open = extracted.reduce((sum, v) => sum + v.issueCounts.open, 0);
  let data: Stage;
  if (extracted.length === 0) {
    data = { key: 'data', label: 'Data', state: 'todo', detail: 'Waiting for a workbook' };
  } else if (open > 0) {
    data = {
      key: 'data',
      label: 'Data',
      state: 'attention',
      detail:
        blocking > 0
          ? `${plural(blocking, 'finding')} blocking`
          : `${plural(open, 'finding')} need you`,
    };
  } else {
    // Confirming the data dictionary (next milestone) is what completes this stage.
    data = { key: 'data', label: 'Data', state: 'active', detail: 'Nothing needs you' };
  }

  const later = (key: StageKey, label: string): Stage => ({
    key,
    label,
    state: 'unavailable',
    detail: 'Not available yet',
  });

  return [
    sources,
    data,
    later('story', 'Story'),
    later('deck', 'Deck'),
    later('delivery', 'Delivery'),
  ];
}
