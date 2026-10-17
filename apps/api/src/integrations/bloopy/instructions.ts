/**
 * Ledger's Bloopy agent instructions. The source of truth is the Markdown
 * document at integrations/bloopy/ledger-agent-instructions.md (repo root), so
 * what humans review is exactly what `bloopy:sync --instructions` applies.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const INSTRUCTIONS_PATH = fileURLToPath(new URL('../../../../../integrations/bloopy/ledger-agent-instructions.md', import.meta.url));

/** Text under a `## <heading>` up to the next `---` rule or `## ` heading. */
function section(md: string, heading: string): string {
  const start = md.indexOf(`\n## ${heading}\n`);
  if (start === -1) throw new Error(`Section "## ${heading}" not found in ${INSTRUCTIONS_PATH}`);
  const body = md.slice(start + heading.length + 5);
  const end = body.search(/\n---\n|\n## /);
  return (end === -1 ? body : body.slice(0, end)).trim();
}

const bullet = (text: string, label: string) => text.match(new RegExp(`\\*\\*${label}:\\*\\*\\s*(.+)`))?.[1]?.trim() ?? '';

export function loadLedgerAgentInstructions(md = readFileSync(INSTRUCTIONS_PATH, 'utf8')) {
  const identity = section(md, 'Identity');
  const communicationStyle = section(md, '3. Communication style');
  const businessInstructions = {
    companyIdentity: section(md, '1. Company identity'),
    persona: section(md, '2. Agent persona'),
    communicationStyle,
  };
  return {
    identity: {
      name: bullet(identity, 'Name'),
      role: bullet(identity, 'Role'),
      company: bullet(identity, 'Company'),
      // Identity carries the one-line summary; the full guidance lives in businessInstructions.
      communicationStyle: communicationStyle.split('\n')[0]!,
    },
    businessInstructions,
    advancedInstructions: section(md, '4. General instructions'),
  };
}
