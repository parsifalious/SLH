// Tests the page's rendered markup/role selection without opening a browser.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'../web');
const load=name=>fs.readFileSync(path.join(root,name),'utf8');
const nodes=new Map();
const ctx=vm.createContext({
  console,URL,URLSearchParams,Date,Map,Set,localStorage:{slhLang:'ru'},
  document:{documentElement:{dataset:{},lang:''},querySelector(s){if(!nodes.has(s))nodes.set(s,{innerHTML:''});return nodes.get(s)},addEventListener(){}},
  location:{search:''},history:{replaceState(){}},window:{addEventListener(){}},studyTools:()=>'<STUDY_TOOLS>'
});
vm.runInContext(load('lang.js'),ctx);
vm.runInContext(load('app.js').replace('load().catch(error);',''),ctx);
function evalCode(code){return vm.runInContext(code,ctx);}
evalCode('render()');
let html=nodes.get('#app').innerHTML;
assert(html.indexOf('/auth/microsoft')<html.indexOf('Регистрация как родитель'));
assert(html.indexOf('Регистрация как родитель')<html.indexOf('Регистрация как администратор'));
assert(html.includes('Вход для родителей и администраторов'));
evalCode('localAuthMode="parent";render()');
html=nodes.get('#app').innerHTML;
assert(html.includes('name="first_name"'));assert(html.includes('name="surname"'));
assert(html.includes('name="role" value="parent"'));assert(!html.includes('name="setup_code"'));
evalCode('localAuthMode="admin";render()');
html=nodes.get('#app').innerHTML;
assert(html.includes('name="role" value="admin"'));assert(html.includes('name="setup_code"'));
evalCode('localAuthMode="login";render()');
html=nodes.get('#app').innerHTML;
assert(!html.includes('name="first_name"'));assert(html.includes('autocomplete="current-password"'));
evalCode('db={me:{name:"Test Parent",role:"parent",id:3},children:[]};render()');
assert(!nodes.get('header').innerHTML.includes('STUDY_TOOLS'));
assert(nodes.get('#content').innerHTML.includes('Пока нет доступа'));
evalCode('db={me:{name:"Test Admin",role:"admin",id:4},users:[]};render()');
assert(!nodes.get('header').innerHTML.includes('STUDY_TOOLS'));
assert(nodes.get('#content').innerHTML.includes('Админ-панель'));
console.log('Authentication UI role buttons, fields, and role-specific pages passed');
// Parent pages use only shared data, with subject-first grades and no editing.
evalCode(`db={me:{name:"Parent",role:"parent",id:30,login:"parent"},children:[
{id:101,name:"Student One",courses:[{id:1,title:"Databases"},{id:2,title:"Linux"}],tasks:[
{id:1,course:1,title:"Lab 11",deadline:"2026-12-20T18:00",done:true,teams_status:"completed",teams_grade:"0/150",imported:1},
{id:2,course:1,title:"Lab 12",deadline:"2026-12-21",done:true,teams_status:"completed",max_points:"25",imported:1},
{id:3,course:2,title:"Linux quiz",deadline:"2026-12-22",done:false,teams_status:"upcoming"},
{id:4,course:1,title:"Manual done",deadline:"2026-12-23",done:true,imported:0}
]},
{id:102,name:"Student Two",courses:[{id:3,title:"Other course"}],tasks:[]}
]};page="dashboard";query="";render()`);
assert(nodes.get('#content').innerHTML.includes('75%'));
assert(nodes.get('header').innerHTML.includes('go grades'));
assert(nodes.get('#content').innerHTML.includes('parentStudent'));
evalCode('go("grades")');
html=nodes.get('#content').innerHTML;
assert(html.includes('<details name="parent-grade-course"'));
assert(!html.includes('<details open'));
assert(html.includes('0 / 150'));
assert(html.includes('— / 25'));
assert(!html.includes('Manual done'));
assert(!html.includes('Other course'));
assert(!html.includes('data-act="edit'));
evalCode('go("tasks");parentCourse="2";content()');
html=nodes.get('#content').innerHTML;
assert(html.includes('Linux quiz'));
assert(!html.includes('Lab 11'));
evalCode('parentCourse="";query="Lab 11";content()');
assert(nodes.get('#content').innerHTML.includes('Lab 11'));
assert(!nodes.get('#content').innerHTML.includes('Lab 12'));
evalCode('parentStudent="102";query="";go("grades")');
assert(nodes.get('#content').innerHTML.includes('Other course'));
assert(!nodes.get('#content').innerHTML.includes('Lab 11'));
for(const language of ['en','ru','kk']){
 evalCode(`lang="${language}";go("tasks")`);
 assert(!nodes.get('#content').innerHTML.includes('parentAllCourses'));
 assert(!nodes.get('#content').innerHTML.includes('parentNoCourse'));
}
console.log('Parent summary, subject-first grades, filters and multiple-student views passed');
evalCode(`lang="en";db={me:{name:"Admin",role:"admin",id:33},users:[{id:33,name:"Admin",login:"root",role:"admin",blocked:false},{id:34,name:"Parent Alpha",login:"parentalpha",role:"parent",blocked:true,courses:0,tasks:0},{id:35,name:"Student Beta",login:"studentbeta",role:"student",blocked:false,courses:2,tasks:5,microsoft:true}],stats:{imported:5},audit:[{actor:33,target:34,action:"block",happened:1797820800,label:"parentalpha"}]};go("users")`);
html=nodes.get('#content').innerHTML;
assert(html.includes('Imported assignments')&&html.includes('Parent Alpha'));
assert(html.includes('data-act="blockUser 34"')&&!html.includes('data-act="blockUser 33"'));
evalCode('adminRoleFilter="parent";content()');
assert(nodes.get('#content').innerHTML.includes('Parent Alpha'));
assert(!nodes.get('#content').innerHTML.includes('Student Beta'));
evalCode('go("auditLog")');
assert(nodes.get('#content').innerHTML.includes('Blocked account'));
assert(nodes.get('#content').innerHTML.includes('parentalpha'));
for(const l of ['en','ru','kk']){
 evalCode(`lang="${l}";go("users")`);
 assert(!nodes.get('#content').innerHTML.includes('adminImported'));
}
console.log('Admin statistics, role filter, block controls and audit markup passed');
