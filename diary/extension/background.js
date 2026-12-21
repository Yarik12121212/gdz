importScripts("scan.js","store.js");

// The portal watcher sends a signal only. Never accept URLs or rows in messages.
async function update(){
    const saved=await chrome.storage.local.get(["enabled","lastPass"]);
    if(!saved.enabled || Date.now()-(saved.lastPass||0)<300000) return;
    if(!await chrome.permissions.contains({origins:["https://sgo.volganet.ru/*"]})) return;
    await chrome.storage.local.set({lastPass:Date.now()});
    const result=await DiaryScan.scan();
    if(!result.pages.length){
        await chrome.storage.local.remove("lastPass");
        return;
    }
    await DiaryStore.save(DiaryScan.combine(result.pages),true);
}
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
    if(message?.type!=="diary-visit" || sender.id!==chrome.runtime.id ||
        sender.frameId!==0 || !sender.tab?.active || !sender.url?.startsWith("https://sgo.volganet.ru/")) return;
    navigator.locks.request("diary-scan",{ifAvailable:true},lock=>lock && update())
        .then(()=>reply(true),()=>reply(false));
    return true;
});

// Restore the opted-in watcher after an unpacked extension update.
chrome.runtime.onInstalled.addListener(async()=>{
    if(!(await chrome.storage.local.get("enabled")).enabled) return;
    const matches=["https://sgo.volganet.ru/*"];
    if(!await chrome.permissions.contains({origins:matches})) return;
    const id="diary-updates";
    const script={id,matches,js:["schedule.js","grades.js","store.js","watch.js"],runAt:"document_idle"};
    const existing=await chrome.scripting.getRegisteredContentScripts({ids:[id]});
    if(existing.length) await chrome.scripting.updateContentScripts([script]);
    else await chrome.scripting.registerContentScripts([script]);
});
