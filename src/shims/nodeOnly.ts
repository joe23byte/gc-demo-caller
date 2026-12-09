// Stand-in for Node-only dependencies of the Platform SDK (file logging, config files).
// They are only required inside `typeof window === 'undefined'` branches and never run in the browser.
export default {};
