// Pure in-memory demo state. This is not an authorization or persistence layer.
const { addSampleStart, SAMPLE_GAMES } = require('./family-demo-plays');
const { normalizeProgressNickname: normalizeSampleNickname } = require('./progress-nickname');
const initialFamilyDemoState = {
  progressEnabled: true,
  nicknames: { player:'Alex', parent:'Sam' },
  nicknameRevision: 0,
  consentRevision: 0,
  basePoints: 3,
  played: [],
  linked: true,
  linkRevision: 0,
  activitySharing: true,
  sharingRevision: 0,
  sharingMessage: null,
  invitation: null,
  invitationRevision: 0,
  connectionMessage: null,
  suggestionRevision: 0,
  suggestions: [{ game: 'Falling Fruits', style: 'gentle' }],
  dismissed: [],
  parentMessage: null,
  playerMessage: null,
};
function familyDemoReducer(state, action) {
  if (!state.progressEnabled && action.type !== 'enable-progress') return state;
  switch (action.type) {
    case 'rename': {
      const name=normalizeSampleNickname(action.name);
      if (!['parent','player'].includes(action.role) || action.confirmed !== true || action.expectedRevision !== state.nicknameRevision || name === null) return state;
      // Same-value edits also invalidate a creator's previously shown preview.
      return { ...state, nicknames:{...state.nicknames,[action.role]:name}, nicknameRevision:state.nicknameRevision+1,
        invitationRevision:state.invitation && state.invitation.creator === action.role ? state.invitationRevision+1 : state.invitationRevision };
    }
    case 'play':
      if (!state.progressEnabled || action.role !== 'player' || action.expectedRevision !== state.consentRevision) return state;
      return { ...state, played:addSampleStart(state.played,action.game) };
    case 'disable-progress':
      if (!state.progressEnabled || action.role !== 'player' || action.confirmed !== true || action.expectedRevision !== state.consentRevision) return state;
      return { ...state, progressEnabled:false, nicknames:{player:'Alex',parent:'Sam'}, nicknameRevision:state.nicknameRevision+1, consentRevision:state.consentRevision+1, basePoints:0, played:[], linked:false, linkRevision:state.linkRevision+1, activitySharing:false, sharingRevision:state.sharingRevision+1, sharingMessage:null, invitation:null, invitationRevision:state.invitationRevision+1, connectionMessage:null, suggestionRevision:state.suggestionRevision+1, suggestions:[], dismissed:[], parentMessage:null, playerMessage:null };
    case 'enable-progress':
      if (state.progressEnabled || action.role !== 'player' || action.confirmed !== true || action.ageConfirmed !== true || action.expectedRevision !== state.consentRevision) return state;
      return { ...state, progressEnabled:true, consentRevision:state.consentRevision+1 };

    case 'dismiss':
      if (!state.linked || action.role !== 'player' || action.expectedRevision !== state.suggestionRevision || !SAMPLE_GAMES.includes(action.game) || !state.suggestions.some(item => item.game === action.game)) return state;
      return { ...state, suggestionRevision:state.suggestionRevision+1, suggestions: state.suggestions.filter(item => item.game !== action.game), dismissed: [...state.dismissed, action.game], playerMessage: 40 };
    case 'restore':
      if (action.role !== 'player' || action.expectedRevision !== state.suggestionRevision || !SAMPLE_GAMES.includes(action.game) || !state.dismissed.includes(action.game)) return state;
      return { ...state, suggestionRevision:state.suggestionRevision+1, dismissed: state.dismissed.filter(game => game !== action.game), playerMessage: 37 };
    case 'suggest':
      if (!state.linked || action.role !== 'parent' || action.expectedRevision !== state.suggestionRevision || !SAMPLE_GAMES.includes(action.game) || !['direct','gentle'].includes(action.style)) return state;
      if (state.dismissed.includes(action.game)) return { ...state, parentMessage: 38 };
      if (state.suggestions.some(item => item.game === action.game)) return { ...state, parentMessage: 39 };
      return { ...state, suggestionRevision:state.suggestionRevision+1, suggestions: [...state.suggestions, { game: action.game, style: action.style }], parentMessage: 28 };
    case 'remove-suggestion':
      if (!state.linked || action.role !== 'parent' || action.confirmed !== true) return state;
      if (action.expectedRevision !== state.suggestionRevision || !state.suggestions.some(item => item.game === action.game)) return { ...state, parentMessage: 96 };
      return { ...state, suggestionRevision:state.suggestionRevision+1, suggestions:state.suggestions.filter(item => item.game !== action.game), parentMessage:95 };
    case 'set-sharing':
      if (!state.linked || action.role !== 'player' || action.confirmed !== true || typeof action.enabled !== 'boolean' || action.expectedRevision !== state.sharingRevision || action.enabled === state.activitySharing) return state;
      return { ...state, activitySharing:action.enabled, sharingRevision:state.sharingRevision+1, sharingMessage:action.enabled ? 61 : 62 };
    // Simulated actions are scoped to the chosen view; no identities, codes or
    // data leave the browser and the expiry button is not a real timer.
    case 'unlink':
      if (!state.linked || !['parent','player'].includes(action.role) || action.confirmed !== true || action.expectedRevision !== state.linkRevision) return state;
      return { ...state, linked:false, linkRevision:state.linkRevision+1, activitySharing:false, sharingRevision:state.sharingRevision+1, sharingMessage:null, invitation:null, invitationRevision:state.invitationRevision+1, suggestions:[], parentMessage:null, playerMessage:null, connectionMessage:57, suggestionRevision:state.suggestionRevision+1 };
    case 'invite':
      if (state.linked || state.invitation || !['parent','player'].includes(action.role) || action.confirmed !== true || action.expectedRevision !== state.invitationRevision) return state;
      return { ...state, invitation:{creator:action.role}, invitationRevision:state.invitationRevision+1, connectionMessage:null };
    case 'accept-invite':
      if (state.linked || !state.invitation || !['parent','player'].includes(action.role) || state.invitation.creator === action.role || action.confirmed !== true || action.expectedRevision !== state.invitationRevision) return state;
      return { ...state, linked:true, linkRevision:state.linkRevision+1, activitySharing:true, sharingRevision:state.sharingRevision+1, sharingMessage:null, invitation:null, invitationRevision:state.invitationRevision+1, connectionMessage:56 };
    case 'decline-invite':
      if (!state.invitation || !['parent','player'].includes(action.role) || state.invitation.creator === action.role || action.expectedRevision !== state.invitationRevision) return state;
      return { ...state, invitation:null, invitationRevision:state.invitationRevision+1, connectionMessage:58 };
    case 'cancel-invite':
      if (!state.invitation || state.invitation.creator !== action.role || action.expectedRevision !== state.invitationRevision) return state;
      return { ...state, invitation:null, invitationRevision:state.invitationRevision+1, connectionMessage:58 };
    case 'expire-invite':
      if (!state.invitation || state.invitation.creator !== action.role || action.expectedRevision !== state.invitationRevision) return state;
      return { ...state, invitation:null, invitationRevision:state.invitationRevision+1, connectionMessage:54 };
    case 'clear-parent-message': return { ...state, parentMessage: null };
    case 'clear-player-message': return { ...state, playerMessage: null };
    default: return state;
  }
}
module.exports = { initialFamilyDemoState, familyDemoReducer, normalizeSampleNickname };
