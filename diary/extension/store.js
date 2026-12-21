globalThis.DiaryStore = {
    async save(data, automatic=false) {
        const updates={};
        for (const type of ["grades","lessons"]) {
            const rows=data?.[type];
            if (rows?.length && rows.length<=2000) updates[type]={rows,updated:Date.now()};
        }
        if (!Object.keys(updates).length) return false;
        if (automatic) {
            const saved=await chrome.storage.local.get(["enabled","grades","lessons"]);
            if (!saved.enabled) return false;
            // Retain the last available homework from a previous
            // scan for matching lessons and days outside the current view.
            if(updates.lessons && saved.lessons?.rows.some(r=>r.homework)){
                const key=r=>JSON.stringify([r.day,r.no,r.title]);
                const previous=new Map(saved.lessons.rows.map(r=>[key(r),r]));
                const days=new Set(updates.lessons.rows.map(r=>r.day));
                for(const row of updates.lessons.rows){
                    const homework=previous.get(key(row))?.homework;
                    if(homework && !row.homework) row.homework=homework;
                }
                const other=saved.lessons.rows.filter(r=>!days.has(r.day));
                if(other.length+updates.lessons.rows.length<=2000) updates.lessons.rows.push(...other);
            }
            // Keep the full term report when a shorter weekly view is opened.
            if (saved.grades?.rows[0]?.columns && !updates.grades?.rows[0]?.columns) delete updates.grades;
            if (!Object.keys(updates).length) return false;
        }
        await chrome.storage.local.set(updates);
        return true;
    }
};
