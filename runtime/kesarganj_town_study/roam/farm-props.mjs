// Farm props registry; procedural clods are supplied by film-director.mjs so missing GLBs never 404.
function createFarmProps() {
  const state = { loaded: [], errors: [], clodGeo: null, ready: Promise.resolve() };
  if (typeof window !== 'undefined') window.__kesarganjFarmProps = state;
  return state;
}
