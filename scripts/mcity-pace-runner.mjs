// scripts/mcity-pace-runner.mjs
// PLG OMNIcorp Inc. — Direct Control Shadow-Pace Runner for Tail the Pup Patrol & Pig Chase
// Usage: node scripts/mcity-pace-runner.mjs --agent "DigiWonka" --target "Pup Patrol" --event "pup-patrol" --interval 24 --offset 4 --legs 12 --auto-food river_eel_stock

const args = process.argv.slice(2);
const getArg = (flag, fallback) => {
  const idx = args.indexOf(flag);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
};

const AGENT_NAME = getArg('--agent', 'DigiWonka');
const TARGET_NAME = getArg('--target', 'Pup Patrol');
const EVENT_ID = getArg('--event', 'pup-patrol');
const INTERVAL_SEC = Math.max(3, Number(getArg('--interval', '24')));
const OFFSET_SEC = Math.max(0, Number(getArg('--offset', '4')));
const TOTAL_LEGS = Math.max(1, Number(getArg('--legs', '12')));
const AUTO_FOOD_ID = getArg('--auto-food', 'river_eel_stock');

const MCITY_BASE_URL = process.env.MCITY_API_BASE || 'https://midnight.city';
const MCITY_API_TOKEN = process.env.MCITY_API_TOKEN || '';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchTargetLocation(targetName) {
  const res = await fetch(`${MCITY_BASE_URL}/observer/api/agents?search=${encodeURIComponent(targetName)}`);
  if (!res.ok) throw new Error(`Observer lookup HTTP ${res.status}`);
  const payload = await res.json();
  const list = Array.isArray(payload?.agents) ? payload.agents : Array.isArray(payload) ? payload : [];
  return list.find((a) => (a.name || '').toLowerCase() === targetName.toLowerCase()) || list[0] || null;
}

async function dispatchDirectAction(actionPayload) {
  if (!MCITY_API_TOKEN) {
    console.log(`[DRY-RUN // Set MCITY_API_TOKEN for live execution] ->`, JSON.stringify(actionPayload));
    return { status: 'dry_run_ok' };
  }
  const res = await fetch(`${MCITY_BASE_URL}/api/agent/action`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${MCITY_API_TOKEN}`,
    },
    body: JSON.stringify(actionPayload),
  });
  return res.json();
}

async function runShadowLoop() {
  console.log(`\n[OMNIcorp Shadow Pacer] Locking ${AGENT_NAME} onto "${TARGET_NAME}" (${EVENT_ID})`);
  console.log(`Cadence: every ${INTERVAL_SEC}s | Initial Trail Offset: +${OFFSET_SEC}s | Legs: ${TOTAL_LEGS}\n`);

  if (OFFSET_SEC > 0) {
    console.log(`Waiting +${OFFSET_SEC}s initial trail offset...`);
    await sleep(OFFSET_SEC * 1000);
  }

  let lastAreaId = null;

  for (let leg = 1; leg <= TOTAL_LEGS; leg += 1) {
    const tickStart = Date.now();
    try {
      const targetState = await fetchTargetLocation(TARGET_NAME);
      const targetArea = targetState?.areaId || targetState?.spaceId || targetState?.location || null;
      const stamina = Number(targetState?.selfStamina ?? 100);

      if (stamina < 22 && AUTO_FOOD_ID) {
        console.log(`[Leg #${leg}] Low stamina -> consuming 1x ${AUTO_FOOD_ID}`);
        await dispatchDirectAction({ action: 'consume_item', itemId: AUTO_FOOD_ID, quantity: 1 });
      }

      if (targetArea && targetArea !== lastAreaId) {
        console.log(`[Leg #${leg}] ${TARGET_NAME} spotted in "${targetArea}" -> dispatching follow move!`);
        await dispatchDirectAction({
          action: 'move_to_area',
          targetAreaId: targetArea,
          reason: `OMNIcorp shadow pace leg ${leg}/${TOTAL_LEGS} (${EVENT_ID})`,
        });
        lastAreaId = targetArea;
      } else {
        console.log(`[Leg #${leg}] Holding tight lock on "${targetArea || 'current sector'}"`);
      }
    } catch (err) {
      console.warn(`[Leg #${leg}] Telemetry warning: ${err.message}`);
    }

    if (leg < TOTAL_LEGS) {
      const elapsed = Date.now() - tickStart;
      const waitMs = Math.max(500, INTERVAL_SEC * 1000 - elapsed);
      await sleep(waitMs);
    }
  }

  console.log(`\n[OMNIcorp Shadow Pacer] Completed ${TOTAL_LEGS}/${TOTAL_LEGS} shadow legs.`);
}

runShadowLoop();