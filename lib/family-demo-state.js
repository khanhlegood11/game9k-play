// Pure in-memory demo state. This is not an authorization or persistence layer.
const initialFamilyDemoState = {
  suggestions: [{ game: 'Falling Fruits', style: 'gentle' }],
  dismissed: [],
  parentMessage: null,
  playerMessage: null,
};
function familyDemoReducer(state, action) {
  switch (action.type) {
    case 'dismiss':
      if (!state.suggestions.some(item => item.game === action.game)) return state;
      return { ...state, suggestions: state.suggestions.filter(item => item.game !== action.game), dismissed: [...state.dismissed, action.game], playerMessage: 40 };
    case 'restore':
      if (!state.dismissed.includes(action.game)) return state;
      return { ...state, dismissed: state.dismissed.filter(game => game !== action.game), playerMessage: 37 };
    case 'suggest':
      if (state.dismissed.includes(action.game)) return { ...state, parentMessage: 38 };
      if (state.suggestions.some(item => item.game === action.game)) return { ...state, parentMessage: 39 };
      return { ...state, suggestions: [...state.suggestions, { game: action.game, style: action.style }], parentMessage: 28 };
    case 'clear-parent-message': return { ...state, parentMessage: null };
    case 'clear-player-message': return { ...state, playerMessage: null };
    default: return state;
  }
}
module.exports = { initialFamilyDemoState, familyDemoReducer };
