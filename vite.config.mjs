import {defineConfig} from "vite";
import {copyFileSync} from "node:fs";
export default defineConfig({
 plugins:[{name:"local-map-workers",closeBundle(){
    for(const file of ["maplibre-gl-worker.mjs","maplibre-gl-shared.mjs"])
      copyFileSync("node_modules/maplibre-gl/dist/"+file,"web/vendor/"+file);
 }}],
 build:{outDir:"web/vendor",emptyOutDir:false,lib:{entry:"web/ui.js",formats:["es"],fileName:()=>"app.js",cssFileName:"app"},reportCompressedSize:false}
});

