/**
 * Provision Ledger's tools on a Bloopy agent.
 *
 *   npm run bloopy:sync                 # dry run: prints the plan
 *   npm run bloopy:sync -- --apply      # make the changes
 *   npm run bloopy:sync -- --apply --instructions   # also set + publish Ledger's agent instructions
 *   npm run bloopy:sync -- --export ledger_toolkit.json   # write an admin-UI import file instead
 *
 * Env: BLOOPY_BASE_URL, BLOOPY_AGENT_ID, BLOOPY_ADMIN_TOKEN (staff JWT), PUBLIC_API_URL, AGENT_TOOLS_API_KEY
 */
import { writeFileSync } from 'node:fs';
import { bloopyToolkitExport } from '../modules/agent/bloopy-toolkit.js';
import { INSTRUCTIONS_PATH, loadLedgerAgentInstructions } from '../integrations/bloopy/instructions.js';
import { BloopyAdminClient, syncBloopy } from '../integrations/bloopy/sync.js';

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const value = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const publicUrl = process.env.PUBLIC_API_URL;
if (!publicUrl) {
  console.error('Set PUBLIC_API_URL: the address Bloopy will use to reach this Ledger API (it must be reachable from Bloopy).');
  process.exit(1);
}

const exportPath = value('export');
if (exportPath) {
  writeFileSync(exportPath, JSON.stringify(bloopyToolkitExport({ publicUrl }), null, 2));
  console.log(`Wrote ${exportPath}. Note: Bloopy's import marks every parameter required; prefer "--apply" to keep optional parameters optional.`);
  process.exit(0);
}

const { BLOOPY_BASE_URL, BLOOPY_AGENT_ID, BLOOPY_ADMIN_TOKEN, AGENT_TOOLS_API_KEY } = process.env;
if (!BLOOPY_BASE_URL || !BLOOPY_AGENT_ID || !BLOOPY_ADMIN_TOKEN) {
  console.error('Set BLOOPY_BASE_URL, BLOOPY_AGENT_ID and BLOOPY_ADMIN_TOKEN (a staff JWT from POST /auth/login).');
  process.exit(1);
}

const admin = new BloopyAdminClient(BLOOPY_BASE_URL, BLOOPY_ADMIN_TOKEN);
await syncBloopy({ admin, agentId: BLOOPY_AGENT_ID, publicUrl, toolsApiKey: AGENT_TOOLS_API_KEY, apply: flag('apply'), log: console.log });

if (flag('instructions')) {
  // Same two calls as the Carepak setup: identity + business instructions, then the flattened instructions + advanced.
  const ins = loadLedgerAgentInstructions();
  if (!flag('apply')) console.log(`Would set identity "${ins.identity.name}" and publish instructions from ${INSTRUCTIONS_PATH} (--apply to do it).`);
  else {
    await admin.setIdentity(BLOOPY_AGENT_ID, { identity: ins.identity, businessInstructions: ins.businessInstructions });
    await admin.setInstructions(BLOOPY_AGENT_ID, { ...ins.businessInstructions, advancedInstructions: ins.advancedInstructions });
    await admin.publish(BLOOPY_AGENT_ID);
    console.log('Agent identity and instructions set and published.');
  }
}
