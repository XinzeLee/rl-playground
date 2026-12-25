// Build a portable copy without a bundler or runtime dependencies.
const fs=require('node:fs');
const path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const html=read('index.html')
  .replace('<link rel="stylesheet" href="./style.css">',()=>'<style>\n'+read('style.css')+'</style>')
  .replace(/<script src="([\w.]+)"><\/script>/g,(_,name)=>'<script>\n'+read(name)+'</script>');
const build=process.argv[2]==='--build';
const out=build ? path.join(__dirname,'RL-Reward-Playground.html') : process.argv[2] || 'RL-Reward-Playground.html';
fs.writeFileSync(out,html,{flag:build?'w':'wx'});
console.log('Built',path.resolve(out));
