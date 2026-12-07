for(const key of ['CELESTIAL_INTEGRATION','NATIVE_MODEL_INTEGRATION','AIRTRAFFIC_INTEGRATION','HUMAN_INTEGRATION','SOLAR_INTEGRATION'])process.env[key]='1';
console.log('Integration flags',JSON.stringify(Object.fromEntries(Object.entries(process.env).filter(([key])=>key.endsWith('_INTEGRATION')))));
await import('./ocean-browser.mjs');
