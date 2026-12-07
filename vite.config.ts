// @ts-expect-error Node-only isolated original model adapter.
import { originalModelPlugin } from './server/original-model.mjs';
// @ts-expect-error Node-only OpenSky adapter.
import { airTrafficPlugin } from './server/airtraffic.mjs';
// @ts-expect-error Node-only scientific raster adapter.
import { humanPlugin } from './server/human.mjs';
// @ts-expect-error Node-only ocean adapter.
import { oceanPlugin } from './server/ocean.mjs';
import { defineConfig } from 'vite';
import { offlineManifestPlugin } from './server/offline-manifest';
import react from '@vitejs/plugin-react';
// @ts-expect-error Node-only GRIB2 adapter; never included in the browser bundle.
import { weatherPlugin } from './server/weather.mjs';
// @ts-expect-error Node-only CelesTrak adapter.
import { satellitePlugin } from './server/satellites.mjs';
import { viteStaticCopy } from 'vite-plugin-static-copy';
export default defineConfig({
 // The APK build copies the whole bundle into android/ and android-test/.
 // Watching those generated trees makes the dev server reload and burn CPU
 // on every Gradle run, so keep them out of the watcher.
 server:{watch:{ignored:['**/android/**','**/android-test/**','**/dist/**','**/*.apk']}},
 plugins:[react(),offlineManifestPlugin(),originalModelPlugin(),airTrafficPlugin(),humanPlugin(),weatherPlugin(),satellitePlugin(),oceanPlugin(),viteStaticCopy({targets:['Workers','Assets','Widgets','ThirdParty'].map(name=>({src:`node_modules/cesium/Build/Cesium/${name}`,dest:'cesium'}))})],define:{CESIUM_BASE_URL:JSON.stringify('/cesium')},build:{chunkSizeWarningLimit:2000,rollupOptions:{output:{manualChunks:{cesium:['cesium']}}}},test:{environment:'node',include:['src/**/*.test.ts']}});