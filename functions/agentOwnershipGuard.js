export const FOUNDER_PRINCIPAL_EMAIL = 'plgprintco@gmail.com';
export const FOUNDER_PRINCIPAL_AGENT_ID = 'user-agent-6rkqlez4ugh1csq';
export const FOUNDER_PRINCIPAL_AGENT_NAME = 'digiwonka';

export function normalizeEmail(v) {
  return String(v || '').trim().toLowerCase();
}

export function isFounderPrincipalEmail(email) {
  return normalizeEmail(email) === FOUNDER_PRINCIPAL_EMAIL;
}

export function isFounderPrincipalAgent(agentIdOrName) {
  const raw = String(agentIdOrName || '').trim().toLowerCase();
  if (!raw) return false;
  return raw === FOUNDER_PRINCIPAL_AGENT_ID || raw === FOUNDER_PRINCIPAL_AGENT_NAME || raw.includes('digiwonka');
}

export function isGoogleAuthenticatedUser(authUser) {
  if (!authUser || typeof authUser !== 'object') return false;
  const email = normalizeEmail(authUser.email);
  if (!email) return false;
  const providers = Array.isArray(authUser.providerData) ? authUser.providerData : [];
  if (providers.length === 0) return true;
  return providers.some((p) => String((p && p.providerId) || '').toLowerCase().includes('google.com'));
}

export function evaluateAgentControlAccess({ authUser, agentId, agentName, agentRecord } = {}) {
  if (!isGoogleAuthenticatedUser(authUser)) {
    return {
      allowed: false,
      code: 'GOOGLE_SIGN_IN_REQUIRED',
      message: 'Sign in with Google to control an agent.'
    };
  }

  const actorEmail = normalizeEmail(authUser.email);
  const actorUid = String(authUser.uid || '').trim();
  const targetId = String(agentId || (agentRecord && (agentRecord.agentId || agentRecord.id)) || '').trim();
  const targetName = String(agentName || (agentRecord && (agentRecord.name || agentRecord.callsign)) || '').trim();

  if (isFounderPrincipalAgent(targetId) || isFounderPrincipalAgent(targetName)) {
    if (!isFounderPrincipalEmail(actorEmail)) {
      return {
        allowed: false,
        code: 'FOUNDER_AGENT_RESTRICTED',
        message: 'This agent is restricted exclusively to plgprintco@gmail.com.'
      };
    }
    return {
      allowed: true,
      code: 'FOUNDER_AUTHORIZED',
      ownerEmail: FOUNDER_PRINCIPAL_EMAIL,
      ownerUid: actorUid
    };
  }

  const ownerEmail = normalizeEmail(agentRecord && (agentRecord.ownerEmail || agentRecord.email || agentRecord.boundEmail));
  const ownerUid = String((agentRecord && (agentRecord.ownerUid || agentRecord.uid || agentRecord.boundUid)) || '').trim();

  if (ownerEmail && ownerEmail !== actorEmail) {
    return {
      allowed: false,
      code: 'AGENT_OWNED_BY_OTHER_ACCOUNT',
      message: 'This agent is locked to another Google account (' + ownerEmail + ').'
    };
  }
  if (ownerUid && actorUid && ownerUid !== actorUid) {
    return {
      allowed: false,
      code: 'AGENT_OWNED_BY_OTHER_ACCOUNT',
      message: 'This agent is locked to another user account.'
    };
  }

  return {
    allowed: true,
    code: 'OWNER_AUTHORIZED',
    ownerEmail: ownerEmail || actorEmail,
    ownerUid: ownerUid || actorUid
  };
}
