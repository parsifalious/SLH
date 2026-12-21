const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const ctx=vm.createContext({Date,localStorage:{getItem(){return null},setItem(){}},document:{documentElement:{style:{setProperty(){}}},querySelector(){return null},addEventListener(){}},setInterval(){}});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../web/focus.js'),'utf8'),ctx);
const now=Date.now(),s={logs:[{task:12,seconds:60},{task:13,seconds:20}],mode:0,task:12,started:now-95000,end:now+5000};
assert(ctx.focusActual(s,12)>=155/60&&ctx.focusActual(s,12)<157/60);
assert.equal(ctx.focusActual(s,13),20/60);
assert.equal(ctx.focusActual({...s,mode:1},12),1);
console.log('Pomodoro includes the active linked session and excludes breaks');
