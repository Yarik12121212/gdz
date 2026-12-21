globalThis.DiaryStore = {
    async save(data, automatic=false) {
        const updates={};
        for (const type of ["grades","lessons"]) {
            const rows=data?.[type];
            if (rows?.length && rows.length<=2000) updates[type]={rows,updated:Date.now()};
        }
        if (!Object.keys(updates).length) return false;
        if (automatic) {
            const saved=await chrome.storage.local.get(["enabled","grades"]);
            if (!saved.enabled) return false;
            // Keep the full term report when a shorter weekly view is opened.
            if (saved.grades?.rows[0]?.columns && !updates.grades?.rows[0]?.columns) delete updates.grades;
            if (!Object.keys(updates).length) return false;
        }
        await chrome.storage.local.set(updates);
        return true;
    }
};
