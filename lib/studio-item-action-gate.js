'use strict';
// One in-flight action per item in this component. Local only; not a server lock.
function createStudioItemActionGate() {
  let active = true;
  const owners = new Map();
  function acquire(key) {
    if (!active || typeof key !== 'string' || !key || owners.has(key)) return null;
    const token = {}; owners.set(key, token);
    return () => { if (!active || owners.get(key) !== token) return false; owners.delete(key); return true; };
  }
  function reset() { owners.clear(); }
  function dispose() { active = false; owners.clear(); }
  return {acquire, reset, dispose};
}
module.exports = {createStudioItemActionGate};
