// ==========================================================================
// VOCABMASTER - CORE APPLICATION LOGIC
// ==========================================================================

// Helper: Detect and exclude deprecated default sample presets
function isSamplePresetTitle(title) {
    if (!title) return false;
    return title.startsWith("TOEIC #1:") || title.startsWith("TOEIC #2:") || title.startsWith("TOEIC #3:") || title === "VOCABULARY TOEIC READING #1";
}

// Preset Folder Customization Options
const PRESET_FOLDER_ICONS = [
    '📁', '📂', '📚', '💼', '🎓', '🌟', '🎯', '💡',
    '🚀', '🏷️', '🌐', '💻', '📝', '🔥', '☕', '🏆',
    '✈️', '🔬', '🎨', '🎵', '🏥', '⚖️'
];

const PRESET_FOLDER_COLORS = [
    { hex: '#3b82f6', name: 'Xanh dương' },
    { hex: '#10b981', name: 'Xanh ngọc lục' },
    { hex: '#6366f1', name: 'Tím Indigo' },
    { hex: '#8b5cf6', name: 'Tím Violet' },
    { hex: '#ec4899', name: 'Hồng tươi' },
    { hex: '#ef4444', name: 'Đỏ san hô' },
    { hex: '#f97316', name: 'Cam rực rỡ' },
    { hex: '#eab308', name: 'Vàng tươi' },
    { hex: '#06b6d4', name: 'Xanh Cyan' },
    { hex: '#14b8a6', name: 'Xanh Teal' },
    { hex: '#64748b', name: 'Xám Slate' },
    { hex: '#0f172a', name: 'Đen Slate' }
];

function normalizeFolderData(raw) {
    if (!raw || !Array.isArray(raw)) return [];
    const list = raw.map(item => {
        if (typeof item === 'string') {
            let color = '#3b82f6';
            let icon = '📁';
            if (item === 'Chưa phân loại') {
                color = '#64748b';
                icon = '📁';
            }
            return { name: item, color, icon };
        }
        return {
            name: item.name || 'Chưa phân loại',
            color: item.color || '#3b82f6',
            icon: item.icon || '📁'
        };
    });

    if (!list.some(f => f.name === 'Chưa phân loại')) {
        list.unshift({ name: 'Chưa phân loại', color: '#64748b', icon: '📁' });
    }
    return list;
}

// ==========================================================================
// 1. STATE & STORAGE MANAGEMENT
// ==========================================================================

let appData = JSON.parse(localStorage.getItem('toeicAppData')) || [];
if (Array.isArray(appData)) {
    // Purge old sample presets if present
    appData = appData.filter(s => !isSamplePresetTitle(s.title));
    localStorage.setItem('toeicAppData', JSON.stringify(appData));
} else {
    appData = [];
    localStorage.setItem('toeicAppData', JSON.stringify(appData));
}

let rawFolderData = JSON.parse(localStorage.getItem('toeicFolderData'));
let folderData = normalizeFolderData(rawFolderData);
if (folderData.some(f => f.name === 'TOEIC Căn Bản' || f.name === 'Môi trường công sở')) {
    folderData = folderData.filter(f => f.name !== 'TOEIC Căn Bản' && f.name !== 'Môi trường công sở');
}
if (!folderData || folderData.length === 0) {
    const existingFolderNames = new Set(["Chưa phân loại", ...appData.map(s => s.folder).filter(Boolean)]);
    folderData = normalizeFolderData(Array.from(existingFolderNames));
}
localStorage.setItem('toeicFolderData', JSON.stringify(folderData));

function saveAppData() {
    localStorage.setItem('toeicAppData', JSON.stringify(appData));
    if (typeof triggerCloudSync === 'function') {
        triggerCloudSync();
    }
}

function saveFolderData() {
    localStorage.setItem('toeicFolderData', JSON.stringify(folderData));
    if (typeof triggerCloudSync === 'function') {
        triggerCloudSync();
    }
}

// ==========================================================================
// SHARED WORD SCHEMA & PATTERN HELPERS (+ V, + Ving, + to V, + N, etc.)
// ==========================================================================

const PATTERN_QUICK_CHIPS = ['+ V', '+ Ving', '+ to V', '+ N', '+ sb/sth'];

function looksLikeWordPattern(val) {
    const clean = String(val || '').trim();
    return clean.startsWith('+');
}

function buildWordObject(eng, pattern, type, vie, starred = false) {
    const cleanEng = String(eng || '').trim();
    const cleanPattern = String(pattern || '').trim();
    const cleanType = String(type || '').trim();
    const cleanVie = String(vie || '').trim();
    const obj = {
        eng: cleanEng,
        type: cleanType,
        vie: cleanVie
    };
    if (cleanPattern) obj.pattern = cleanPattern;
    if (starred) obj.starred = true;
    return obj;
}

/**
 * Parses a delimited vocabulary/phrase line supporting:
 * - 4+ columns: eng # pattern # type # vie
 * - 3 columns:  eng # pattern (+...) # vie  OR  eng # type # vie
 * - 2 columns:  eng # vie
 */
function parseDelimitedWordLine(rawLine, termSep = '#', allowTabFallback = false) {
    const clean = String(rawLine || '').trim();
    if (!clean) return null;

    const sep = termSep || '#';
    let parts = clean.split(sep);
    if (parts.length === 1 && allowTabFallback && clean.includes('\t')) {
        parts = clean.split('\t');
    }

    if (parts.length < 2) return null;

    let eng = '';
    let pattern = '';
    let type = '';
    let vie = '';

    if (parts.length >= 4) {
        eng = parts[0].trim();
        pattern = parts[1].trim();
        type = parts[2].trim();
        vie = parts.slice(3).join(sep).trim();
    } else if (parts.length === 3) {
        eng = parts[0].trim();
        const mid = parts[1].trim();
        if (looksLikeWordPattern(mid)) {
            pattern = mid;
            type = '';
        } else {
            pattern = '';
            type = mid;
        }
        vie = parts[2].trim();
    } else {
        eng = parts[0].trim();
        vie = parts[1].trim();
    }

    if (!eng && !vie) return null;
    return buildWordObject(eng, pattern, type, vie);
}

function renderPatternBadgeHtml(pattern, extraClass = '') {
    const clean = String(pattern || '').trim();
    if (!clean) return '';
    const cls = extraClass ? `word-pattern-badge ${extraClass}` : 'word-pattern-badge';
    return `<span class="${cls}" title="Cấu trúc đi kèm">${escapeHtml(clean)}</span>`;
}

function renderPatternColumnCellHtml(pattern) {
    const badge = renderPatternBadgeHtml(pattern, 'is-col');
    return badge || `<span class="cell-muted-dash">-</span>`;
}

// --- HEADER SHORTCUT POPOVER (? ICON) ---
let shortcutPopoverCloseTimer = null;

window.openShortcutHelpPopover = function() {
    if (shortcutPopoverCloseTimer) {
        clearTimeout(shortcutPopoverCloseTimer);
        shortcutPopoverCloseTimer = null;
    }
    const pop = document.getElementById('shortcutHelpPopover');
    const btn = document.getElementById('shortcutHelpBtn');
    if (pop) pop.style.display = 'block';
    if (btn) btn.setAttribute('aria-expanded', 'true');
};

window.closeShortcutHelpPopover = function() {
    if (shortcutPopoverCloseTimer) {
        clearTimeout(shortcutPopoverCloseTimer);
        shortcutPopoverCloseTimer = null;
    }
    const pop = document.getElementById('shortcutHelpPopover');
    const btn = document.getElementById('shortcutHelpBtn');
    if (pop) pop.style.display = 'none';
    if (btn) btn.setAttribute('aria-expanded', 'false');
};

function scheduleShortcutPopoverClose() {
    if (shortcutPopoverCloseTimer) clearTimeout(shortcutPopoverCloseTimer);
    shortcutPopoverCloseTimer = setTimeout(() => {
        window.closeShortcutHelpPopover();
    }, 110);
}

let isShortcutPopoverInitialized = false;
function initShortcutHelpPopover() {
    if (isShortcutPopoverInitialized) return;
    isShortcutPopoverInitialized = true;

    const wrap = document.getElementById('shortcutHelpWrap');
    const btn = document.getElementById('shortcutHelpBtn');
    const pop = document.getElementById('shortcutHelpPopover');

    if (wrap && btn && pop) {
        wrap.addEventListener('mouseenter', window.openShortcutHelpPopover);
        wrap.addEventListener('mouseleave', scheduleShortcutPopoverClose);
        pop.addEventListener('mouseenter', window.openShortcutHelpPopover);
        pop.addEventListener('mouseleave', scheduleShortcutPopoverClose);
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (pop.style.display === 'none' || !pop.style.display) {
                window.openShortcutHelpPopover();
            } else {
                window.closeShortcutHelpPopover();
            }
        });
    }

    // Close immediately on scroll, wheel, Escape, or outside click
    window.addEventListener('scroll', window.closeShortcutHelpPopover, { passive: true });
    window.addEventListener('wheel', window.closeShortcutHelpPopover, { passive: true });
    document.addEventListener('scroll', window.closeShortcutHelpPopover, { capture: true, passive: true });
    document.addEventListener('keydown', (e) => {
        if (e && e.key === 'Escape') window.closeShortcutHelpPopover();
    });
    document.addEventListener('click', (e) => {
        if (wrap && e && e.target && !wrap.contains(e.target)) {
            window.closeShortcutHelpPopover();
        }
    });
}

window.applyQuickInputChip = function(inputId, value) {
    const input = document.getElementById(inputId);
    if (!input) return;
    input.value = value;
    input.focus();
};

function getFolderMeta(folderName) {
    const target = folderName || 'Chưa phân loại';
    const found = folderData.find(f => f.name === target);
    if (found) return found;
    return { name: target, color: '#64748b', icon: '📁' };
}

// Lightweight Toast Notification
window.showToast = function(message) {
    if (!message) return;
    try {
        let toast = document.getElementById('appToast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'appToast';
            toast.className = 'app-toast';
            document.body.appendChild(toast);
        }
        toast.textContent = message;
        toast.classList.add('show');
        if (window._toastTimer) clearTimeout(window._toastTimer);
        window._toastTimer = setTimeout(() => {
            if (toast) toast.classList.remove('show');
        }, 2200);
    } catch (e) {
        console.log('[Toast]', message);
    }
};

// ==========================================================================
// LEVEL 2 UNDO / REDO ENGINE (Ctrl+Z & Ctrl+Y / Ctrl+Shift+Z)
// ==========================================================================
const MAX_UNDO_DEPTH = 35;
const undoStack = [];
const redoStack = [];

function pushUndoAction(action) {
    if (!action || !action.type) return;
    undoStack.push(action);
    if (undoStack.length > MAX_UNDO_DEPTH) {
        undoStack.shift();
    }
    // Clear redo history on any new user action
    redoStack.length = 0;
}

window.undoStack = undoStack;
window.redoStack = redoStack;
window.pushUndoAction = pushUndoAction;

function executeUndo(action) {
    switch (action.type) {
        case 'CLEAR_STUDY_RESULTS': {
            const { setIndex, items } = action.data;
            const answers = loadStudyAnswers(setIndex);
            const results = loadStudyResults(setIndex);
            const set = getSetByIndex(setIndex);

            items.forEach(item => {
                answers[item.wordIndex] = item.answer;
                results[item.wordIndex] = item.result;

                if (currentSetIndex === setIndex && currentView === 'detail' && currentSetTab === 'study') {
                    const input = document.querySelector(`#vocabTable .answer-input[data-index="${item.wordIndex}"]`);
                    if (input) {
                        input.value = item.answer || '';
                        input.classList.remove('input-correct', 'input-wrong', 'input-revealed');
                        if (item.result === 'correct') input.classList.add('input-correct');
                        else if (item.result === 'wrong') input.classList.add('input-wrong');
                        else if (item.result === 'revealed') input.classList.add('input-revealed');
                    }

                    const resultCell = document.querySelector(`.result-cell[data-result-for="${item.wordIndex}"]`);
                    if (resultCell && set && set.words[item.wordIndex]) {
                        const wordVie = set.words[item.wordIndex].vie;
                        if (item.result === 'correct') {
                            resultCell.innerHTML = `
                                <div class="result-cell-content">
                                    <span class="result-correct">✅ Đúng</span>
                                    <button class="btn-clear-single-res" onclick="clearSingleRowResult(${item.wordIndex}, event)" title="Xóa kết quả dòng này">✕</button>
                                </div>`;
                        } else if (item.result === 'wrong') {
                            resultCell.innerHTML = `
                                <div class="result-cell-content">
                                    <span class="result-wrong">❌ Sai</span> <span class="result-expected">(${escapeHtml(wordVie)})</span>
                                    <button class="btn-clear-single-res" onclick="clearSingleRowResult(${item.wordIndex}, event)" title="Xóa kết quả dòng này">✕</button>
                                </div>`;
                        } else if (item.result === 'revealed') {
                            resultCell.innerHTML = `
                                <div class="result-cell-content">
                                    <span class="result-revealed">💡 Đáp án:</span> <span class="result-expected">(${escapeHtml(wordVie)})</span>
                                    <button class="btn-clear-single-res" onclick="clearSingleRowResult(${item.wordIndex}, event)" title="Xóa kết quả dòng này">✕</button>
                                </div>`;
                        } else {
                            resultCell.innerHTML = `<button class="btn-show-hint" onclick="revealStudyAnswer(${item.wordIndex})" title="Xem đáp án (Ctrl+Enter hoặc F2)">💡 Đáp án</button>`;
                        }
                    }
                }
            });

            saveStudyAnswers(setIndex, answers);
            saveStudyResults(setIndex, results);
            if (currentSetIndex === setIndex) {
                updateStudyStats();
            }
            if (typeof clearRowSelection === 'function') {
                clearRowSelection(true);
            }
            break;
        }

        case 'CLEAR_ALL_STUDY_RESULTS': {
            const { setIndex, previousAnswers, previousResults } = action.data;
            saveStudyAnswers(setIndex, previousAnswers);
            saveStudyResults(setIndex, previousResults);
            if (currentSetIndex === setIndex && currentView === 'detail' && currentSetTab === 'study') {
                renderStudyTable();
            }
            if (typeof clearRowSelection === 'function') {
                clearRowSelection(true);
            }
            break;
        }

        case 'TOGGLE_STAR': {
            const { setIndex, wordIndex, prevStarred, isVirtual, originalSetIndex, originalWordIndex } = action.data;
            const targetSet = getSetByIndex(setIndex);
            if (targetSet && targetSet.words[wordIndex]) {
                targetSet.words[wordIndex].starred = prevStarred;
            }
            if (isVirtual && typeof originalSetIndex === 'number' && appData[originalSetIndex]?.words[originalWordIndex]) {
                appData[originalSetIndex].words[originalWordIndex].starred = prevStarred;
            }
            saveAppData();

            if (currentView === 'detail') {
                if (currentSetTab === 'study') {
                    const tr = document.querySelector(`tr[data-word-index="${wordIndex}"]`);
                    if (tr) {
                        tr.classList.toggle('row-starred', prevStarred);
                        const btn = tr.querySelector('.star-btn');
                        if (btn) {
                            btn.classList.toggle('active', prevStarred);
                            btn.innerHTML = prevStarred ? '⭐' : '☆';
                            btn.title = prevStarred ? 'Bỏ đánh dấu (Alt+S)' : 'Đánh dấu cần ôn (Alt+S)';
                        }
                    }
                    updateStudyFilterCounts();
                    if (currentStudyFilter === 'starred') renderStudyTable();
                } else if (currentSetTab === 'list') {
                    renderWordListTable();
                } else if (currentSetTab === 'phraseAI' && typeof renderPhraseAISection === 'function') {
                    renderPhraseAISection();
                }
            }
            break;
        }

        case 'DELETE_WORD': {
            const { setIndex, wordIndex, word, savedAnswer, savedResult } = action.data;
            if (appData[setIndex]) {
                appData[setIndex].words.splice(wordIndex, 0, word);
                saveAppData();

                const ans = loadStudyAnswers(setIndex);
                ans.splice(wordIndex, 0, savedAnswer);
                saveStudyAnswers(setIndex, ans);

                const res = loadStudyResults(setIndex);
                res.splice(wordIndex, 0, savedResult);
                saveStudyResults(setIndex, res);

                if (currentView === 'detail' && currentSetIndex === setIndex) {
                    renderSetDetail();
                }
            }
            break;
        }

        case 'DELETE_SET': {
            const { setIndex, set, savedAnswers, savedResults } = action.data;
            const insertIdx = Math.min(setIndex, appData.length);
            appData.splice(insertIdx, 0, set);
            saveAppData();

            if (savedAnswers && savedAnswers.length > 0) {
                saveStudyAnswers(insertIdx, savedAnswers);
            }
            if (savedResults && savedResults.length > 0) {
                saveStudyResults(insertIdx, savedResults);
            }

            renderLibrary();
            break;
        }

        case 'DELETE_FOLDER': {
            const { folder, affectedSetIndices } = action.data;
            if (!folderData.some(f => f.name === folder.name)) {
                folderData.push(folder);
                saveFolderData();
            }
            (affectedSetIndices || []).forEach(idx => {
                if (appData[idx]) {
                    appData[idx].folder = folder.name;
                }
            });
            saveAppData();
            renderLibrary();
            break;
        }

        case 'SWAP_WORDS': {
            const { setIndex, items } = action.data;
            const targetSet = getSetByIndex(setIndex);
            const answers = loadStudyAnswers(setIndex);
            const results = loadStudyResults(setIndex);

            items.forEach(it => {
                if (targetSet && targetSet.words[it.wordIndex]) {
                    targetSet.words[it.wordIndex].eng = it.prevEng;
                    targetSet.words[it.wordIndex].vie = it.prevVie;
                }
                if (it.isVirtual && typeof it.originalSetIndex === 'number' && appData[it.originalSetIndex]?.words[it.originalWordIndex]) {
                    appData[it.originalSetIndex].words[it.originalWordIndex].eng = it.prevEng;
                    appData[it.originalSetIndex].words[it.originalWordIndex].vie = it.prevVie;
                }
                answers[it.wordIndex] = it.prevAns;
                results[it.wordIndex] = it.prevRes;
            });

            saveAppData();
            saveStudyAnswers(setIndex, answers);
            saveStudyResults(setIndex, results);

            if (currentSetIndex === setIndex && currentView === 'detail') {
                if (currentSetTab === 'study') {
                    renderStudyTable();
                } else if (currentSetTab === 'list') {
                    renderWordListTable();
                }
            }
            if (typeof clearRowSelection === 'function') {
                clearRowSelection(true);
            }
            break;
        }
    }
}

function executeRedo(action) {
    switch (action.type) {
        case 'CLEAR_STUDY_RESULTS': {
            const { setIndex, items } = action.data;
            const indices = items.map(it => it.wordIndex);
            if (currentSetIndex === setIndex && currentView === 'detail' && currentSetTab === 'study') {
                clearStudyResultsForIndices(indices, true);
            } else {
                const answers = loadStudyAnswers(setIndex);
                const results = loadStudyResults(setIndex);
                indices.forEach(wIdx => {
                    answers[wIdx] = '';
                    results[wIdx] = null;
                });
                saveStudyAnswers(setIndex, answers);
                saveStudyResults(setIndex, results);
            }
            if (typeof clearRowSelection === 'function') {
                clearRowSelection(true);
            }
            break;
        }

        case 'CLEAR_ALL_STUDY_RESULTS': {
            const { setIndex } = action.data;
            clearStudyAnswersForSet(setIndex);
            if (currentSetIndex === setIndex && currentView === 'detail' && currentSetTab === 'study') {
                renderStudyTable();
            }
            if (typeof clearRowSelection === 'function') {
                clearRowSelection(true);
            }
            break;
        }

        case 'TOGGLE_STAR': {
            const { setIndex, wordIndex, newStarred, isVirtual, originalSetIndex, originalWordIndex } = action.data;
            const targetSet = getSetByIndex(setIndex);
            if (targetSet && targetSet.words[wordIndex]) {
                targetSet.words[wordIndex].starred = newStarred;
            }
            if (isVirtual && typeof originalSetIndex === 'number' && appData[originalSetIndex]?.words[originalWordIndex]) {
                appData[originalSetIndex].words[originalWordIndex].starred = newStarred;
            }
            saveAppData();

            if (currentView === 'detail') {
                if (currentSetTab === 'study') {
                    const tr = document.querySelector(`tr[data-word-index="${wordIndex}"]`);
                    if (tr) {
                        tr.classList.toggle('row-starred', newStarred);
                        const btn = tr.querySelector('.star-btn');
                        if (btn) {
                            btn.classList.toggle('active', newStarred);
                            btn.innerHTML = newStarred ? '⭐' : '☆';
                            btn.title = newStarred ? 'Bỏ đánh dấu (Alt+S)' : 'Đánh dấu cần ôn (Alt+S)';
                        }
                    }
                    updateStudyFilterCounts();
                    if (currentStudyFilter === 'starred') renderStudyTable();
                } else if (currentSetTab === 'list') {
                    renderWordListTable();
                } else if (currentSetTab === 'phraseAI' && typeof renderPhraseAISection === 'function') {
                    renderPhraseAISection();
                }
            }
            break;
        }

        case 'DELETE_WORD': {
            const { setIndex, wordIndex } = action.data;
            if (appData[setIndex] && appData[setIndex].words[wordIndex]) {
                appData[setIndex].words.splice(wordIndex, 1);
                saveAppData();

                const ans = loadStudyAnswers(setIndex);
                if (ans && ans.length > wordIndex) {
                    ans.splice(wordIndex, 1);
                    saveStudyAnswers(setIndex, ans);
                }

                const res = loadStudyResults(setIndex);
                if (res && res.length > wordIndex) {
                    res.splice(wordIndex, 1);
                    saveStudyResults(setIndex, res);
                }

                if (currentView === 'detail' && currentSetIndex === setIndex) {
                    renderSetDetail();
                }
            }
            break;
        }

        case 'DELETE_SET': {
            const { setIndex, set } = action.data;
            let targetIdx = appData.findIndex(s => s.title === set.title);
            if (targetIdx === -1) targetIdx = Math.min(setIndex, appData.length - 1);
            if (targetIdx >= 0 && targetIdx < appData.length) {
                clearStudyAnswersForSet(targetIdx);
                appData.splice(targetIdx, 1);
                saveAppData();
                if (currentSetIndex >= appData.length) {
                    currentSetIndex = Math.max(0, appData.length - 1);
                }
                saveNavState();
                renderLibrary();
            }
            break;
        }

        case 'DELETE_FOLDER': {
            const { folder } = action.data;
            appData.forEach(set => {
                if (set.folder === folder.name) {
                    set.folder = "Chưa phân loại";
                }
            });
            saveAppData();
            folderData = folderData.filter(f => f.name !== folder.name);
            saveFolderData();
            if (currentOpenedFolder === folder.name) {
                closeFolderContents();
            } else {
                renderLibrary();
            }
            break;
        }

        case 'SWAP_WORDS': {
            const { setIndex, items } = action.data;
            const targetSet = getSetByIndex(setIndex);
            const answers = loadStudyAnswers(setIndex);
            const results = loadStudyResults(setIndex);

            items.forEach(it => {
                if (targetSet && targetSet.words[it.wordIndex]) {
                    targetSet.words[it.wordIndex].eng = it.prevVie;
                    targetSet.words[it.wordIndex].vie = it.prevEng;
                }
                if (it.isVirtual && typeof it.originalSetIndex === 'number' && appData[it.originalSetIndex]?.words[it.originalWordIndex]) {
                    appData[it.originalSetIndex].words[it.originalWordIndex].eng = it.prevVie;
                    appData[it.originalSetIndex].words[it.originalWordIndex].vie = it.prevEng;
                }
                answers[it.wordIndex] = '';
                results[it.wordIndex] = null;
            });

            saveAppData();
            saveStudyAnswers(setIndex, answers);
            saveStudyResults(setIndex, results);

            if (currentSetIndex === setIndex && currentView === 'detail') {
                if (currentSetTab === 'study') {
                    renderStudyTable();
                } else if (currentSetTab === 'list') {
                    renderWordListTable();
                }
            }
            if (typeof clearRowSelection === 'function') {
                clearRowSelection(true);
            }
            break;
        }
    }
}

window.performUndo = function() {
    if (undoStack.length === 0) {
        showToast('ℹ️ Không có thao tác nào để hoàn tác.');
        return;
    }

    const action = undoStack.pop();
    try {
        executeUndo(action);
        redoStack.push(action);
        showToast(`↩️ Đã hoàn tác: ${action.description}`);
    } catch (err) {
        console.error('Lỗi khi thực hiện hoàn tác:', err);
        showToast('⚠️ Không thể hoàn tác thao tác này.');
    }
};

window.performRedo = function() {
    if (redoStack.length === 0) {
        showToast('ℹ️ Không có thao tác nào để làm lại.');
        return;
    }

    const action = redoStack.pop();
    try {
        executeRedo(action);
        undoStack.push(action);
        showToast(`↪️ Đã làm lại: ${action.description}`);
    } catch (err) {
        console.error('Lỗi khi thực hiện làm lại:', err);
        showToast('⚠️ Không thể làm lại thao tác này.');
    }
};

// Current App View State
let currentView = 'library'; // 'library', 'detail', 'test'
let currentLibraryTab = 'sets'; // 'sets', 'phrases', 'folders'
let currentOpenedFolder = null; // null if browsing all folders, or string folderName when inside a folder
let currentSetIndex = 0;
let currentSetTab = 'study'; // 'study', 'phraseAI', 'manage', 'list'
let currentPhraseStage = 'part1'; // 'part1', 'part2', 'part3', 'part4'
let currentPhraseFilter = 'all'; // 'all', 'starred'
let isAutoSpeakEnabled = true;
let currentStudyFilter = 'all'; // 'all', 'starred'
let currentListFilterStarred = false; // boolean for list tab

function isPhraseSet(set) {
    return Boolean(set && set.setType === 'phrase');
}

function isVirtualHubIndex(idx) {
    return idx === 'starred_hub' || idx === 'starred_phrase_hub';
}

function getSetByIndex(index) {
    if (index === 'starred_hub') return getStarredHubVirtualSet();
    if (index === 'starred_phrase_hub') return getStarredPhraseHubVirtualSet();
    return appData[index];
}

function getCurrentSet() {
    return getSetByIndex(currentSetIndex);
}

function getStarredHubVirtualSet() {
    const starredWords = [];
    appData.forEach((set, sIdx) => {
        if (isPhraseSet(set)) return; // Only Vocabulary sets in Sổ tay từ vựng
        (set.words || []).forEach((w, wIdx) => {
            if (w.starred) {
                starredWords.push({
                    ...w,
                    _originalSetIndex: sIdx,
                    _originalWordIndex: wIdx,
                    _originSetTitle: set.title
                });
            }
        });
    });
    return {
        title: "⭐ Sổ tay các từ cần ôn",
        folder: "Tổng hợp",
        setType: "vocab",
        isVirtualStarredSet: true,
        words: starredWords
    };
}

function getStarredPhraseHubVirtualSet() {
    const starredPhrases = [];
    appData.forEach((set, sIdx) => {
        if (!isPhraseSet(set)) return; // Only Phrase sets in Sổ tay cụm từ
        (set.words || []).forEach((w, wIdx) => {
            if (w.starred) {
                starredPhrases.push({
                    ...w,
                    _originalSetIndex: sIdx,
                    _originalWordIndex: wIdx,
                    _originSetTitle: set.title
                });
            }
        });
    });
    return {
        title: "⭐ Sổ tay cụm từ cần ôn",
        folder: "Tổng hợp cụm từ",
        setType: "phrase",
        isVirtualStarredSet: true,
        words: starredPhrases
    };
}

window.openStarredHubSet = function() {
    const hubSet = getStarredHubVirtualSet();
    if (hubSet.words.length === 0) {
        alert("Bạn chưa có từ vựng nào được đánh dấu ⭐. Hãy bấm vào biểu tượng ngôi sao bên cạnh mỗi từ vựng để thêm vào sổ tay cần ôn nhé!");
        return;
    }
    currentSetIndex = 'starred_hub';
    currentSetTab = 'study';
    currentStudyFilter = 'all';
    navigateTo('detail');
    switchSetTab('study');
    saveNavState();
};

window.openStarredPhraseHubSet = function(startInAI = false) {
    const hubSet = getStarredPhraseHubVirtualSet();
    if (hubSet.words.length === 0) {
        alert("Bạn chưa có cụm từ nào được đánh dấu ⭐. Hãy bấm vào ngôi sao bên cạnh cụm từ để thêm vào sổ tay cần ôn nhé!");
        return;
    }
    currentSetIndex = 'starred_phrase_hub';
    currentSetTab = startInAI ? 'phraseAI' : 'study';
    currentStudyFilter = 'all';
    navigateTo('detail');
    switchSetTab(currentSetTab);
    saveNavState();
};

// Folder Modal State
let folderModalEditingName = null; // null = create new, string = editing target
let folderModalSelectedIcon = '📁';
let folderModalSelectedColor = '#3b82f6';

// Active Test State
let activeTestState = {
    selectedSetIndices: [],
    questions: [],
    currentIndex: 0,
    answers: [],
    results: [], // null, true, false
    direction: 'en-vi', // 'en-vi' | 'vi-en'
    layout: 'table', // 'table' | 'card'
    autoSpeak: true,
    wrongQuestions: []
};

// ==========================================================================
// 2. THEME & NAVIGATION CONTROLS
// ==========================================================================

function initTheme() {
    const savedTheme = localStorage.getItem('vocab_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
    updateThemeIcon(savedTheme);
}

function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') || 'dark';
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('vocab_theme', next);
    updateThemeIcon(next);
}

function updateThemeIcon(theme) {
    const darkIcon = document.querySelector('.theme-icon-dark');
    const lightIcon = document.querySelector('.theme-icon-light');
    if (darkIcon && lightIcon) {
        darkIcon.style.display = theme === 'dark' ? 'inline' : 'none';
        lightIcon.style.display = theme === 'light' ? 'inline' : 'none';
    }
}

// --- NAVIGATION & VIEW STATE PERSISTENCE ---
function saveNavState() {
    try {
        const state = {
            currentView,
            currentLibraryTab,
            currentOpenedFolder,
            currentSetIndex,
            currentSetTab,
            currentPhraseStage,
            currentPhraseFilter,
            isAutoSpeakEnabled
        };
        localStorage.setItem('toeicNavState', JSON.stringify(state));
    } catch (e) {
        console.warn('Could not save nav state:', e);
    }
}

window.navigateTo = function(viewName) {
    currentView = viewName;
    
    // Hide all view sections
    document.getElementById('libraryView').style.display = 'none';
    document.getElementById('createSetView').style.display = 'none';
    document.getElementById('setDetailView').style.display = 'none';
    document.getElementById('testView').style.display = 'none';

    // Update main nav buttons
    document.getElementById('navBtnLibrary').classList.toggle('active', viewName === 'library');
    document.getElementById('navBtnTest').classList.toggle('active', viewName === 'test');

    if (viewName === 'library') {
        document.getElementById('libraryView').style.display = 'flex';
        renderLibrary();
    } else if (viewName === 'createSet') {
        document.getElementById('createSetView').style.display = 'flex';
    } else if (viewName === 'detail') {
        document.getElementById('setDetailView').style.display = 'flex';
        renderSetDetail();
    } else if (viewName === 'test') {
        document.getElementById('testView').style.display = 'flex';
        initTestSetup();
    }

    saveNavState();
};

// ==========================================================================
// 3. LIBRARY VIEW (SETS & FOLDERS)
// ==========================================================================

window.switchLibraryTab = function(tabName) {
    const validTabs = ['sets', 'phrases', 'folders'];
    currentLibraryTab = validTabs.includes(tabName) ? tabName : 'sets';

    document.getElementById('libTabSets')?.classList.toggle('active', currentLibraryTab === 'sets');
    document.getElementById('libTabPhrases')?.classList.toggle('active', currentLibraryTab === 'phrases');
    document.getElementById('libTabFolders')?.classList.toggle('active', currentLibraryTab === 'folders');

    const setsCont = document.getElementById('setsContainer');
    const phrasesCont = document.getElementById('phrasesContainer');
    const foldersCont = document.getElementById('foldersContainer');

    if (setsCont) setsCont.style.display = currentLibraryTab === 'sets' ? 'block' : 'none';
    if (phrasesCont) phrasesCont.style.display = currentLibraryTab === 'phrases' ? 'block' : 'none';
    if (foldersCont) foldersCont.style.display = currentLibraryTab === 'folders' ? 'block' : 'none';

    renderLibrary();
    saveNavState();
};

function populateFolderFilterDropdown(selectId) {
    const selectEl = document.getElementById(selectId);
    if (!selectEl) return;
    const prevVal = selectEl.value;
    selectEl.innerHTML = '<option value="">Tất cả thư mục</option>';
    folderData.forEach(folder => {
        const fName = typeof folder === 'string' ? folder : folder.name;
        const fIcon = typeof folder === 'string' ? '📁' : (folder.icon || '📁');
        selectEl.innerHTML += `<option value="${escapeHtml(fName)}" ${prevVal === fName ? 'selected' : ''}>${fIcon} ${escapeHtml(fName)}</option>`;
    });
}

function renderLibrary() {
    const vocabCount = appData.filter(s => !isPhraseSet(s)).length;
    const phraseCount = appData.filter(s => isPhraseSet(s)).length;

    const totalSetsEl = document.getElementById('totalSetsCount');
    const totalPhrasesEl = document.getElementById('totalPhrasesCount');
    const totalFoldersEl = document.getElementById('totalFoldersCount');

    if (totalSetsEl) totalSetsEl.textContent = vocabCount;
    if (totalPhrasesEl) totalPhrasesEl.textContent = phraseCount;
    if (totalFoldersEl) totalFoldersEl.textContent = folderData.length;

    populateFolderFilterDropdown('folderFilterSelect');
    populateFolderFilterDropdown('phraseFolderFilterSelect');

    if (currentLibraryTab === 'sets') {
        renderSetsCards();
    } else if (currentLibraryTab === 'phrases') {
        renderPhraseSetsCards();
    } else {
        if (currentOpenedFolder) {
            document.getElementById('foldersOverview').style.display = 'none';
            document.getElementById('folderContentsView').style.display = 'block';
            renderFolderContentsView();
        } else {
            document.getElementById('foldersOverview').style.display = 'block';
            document.getElementById('folderContentsView').style.display = 'none';
            renderFoldersCards();
        }
    }
}

function renderCardsByKind(kind) {
    const isPhrase = kind === 'phrase';
    const listEl = document.getElementById(isPhrase ? 'phrasesList' : 'setsList');
    const emptyEl = document.getElementById(isPhrase ? 'emptyPhrasesState' : 'emptySetsState');
    const searchEl = document.getElementById(isPhrase ? 'phraseSearchInput' : 'setSearchInput');
    const folderFilterEl = document.getElementById(isPhrase ? 'phraseFolderFilterSelect' : 'folderFilterSelect');

    if (!listEl || !emptyEl) return;

    const searchQuery = (searchEl?.value || '').trim().toLowerCase();
    const folderFilter = folderFilterEl?.value || '';

    listEl.innerHTML = '';

    // Count total starred items strictly within this kind (vocab vs phrase)
    let totalStarredItems = 0;
    appData.forEach(s => {
        if (isPhraseSet(s) !== isPhrase) return;
        (s.words || []).forEach(w => {
            if (w.starred) totalStarredItems++;
        });
    });

    const filtered = appData
        .map((set, originalIndex) => ({ set, originalIndex }))
        .filter(({ set }) => {
            if (isPhraseSet(set) !== isPhrase) return false;
            const matchSearch = (set.title || '').toLowerCase().includes(searchQuery);
            const matchFolder = !folderFilter || set.folder === folderFilter;
            return matchSearch && matchFolder;
        });

    const hubTitleLower = isPhrase ? 'sổ tay cụm từ cần ôn' : 'sổ tay các từ cần ôn';
    const showStarredHubCard = totalStarredItems > 0 && !folderFilter && (!searchQuery || hubTitleLower.includes(searchQuery));

    if (filtered.length === 0 && !showStarredHubCard) {
        listEl.style.display = 'none';
        emptyEl.style.display = 'block';
        return;
    }

    listEl.style.display = 'grid';
    emptyEl.style.display = 'none';

    if (showStarredHubCard) {
        const hubCard = document.createElement('div');
        hubCard.className = 'set-card starred-hub-card';
        hubCard.onclick = () => isPhrase ? openStarredPhraseHubSet(false) : openStarredHubSet();
        hubCard.innerHTML = `
            <div>
                <div class="set-card-meta flex-between">
                    <span class="set-card-folder starred-folder-tag">
                        ⭐ Ôn tập tập trung
                    </span>
                    <span class="badge-smart-hub">${isPhrase ? 'Tổng hợp cụm từ' : 'Tự động tổng hợp'}</span>
                </div>
                <h3 class="set-card-title text-starred-title">${isPhrase ? '⭐ Sổ tay cụm từ cần ôn' : '⭐ Sổ tay các từ cần ôn'}</h3>
                <p class="starred-card-desc">${isPhrase ? 'Gồm tất cả các cụm từ bạn đã đánh dấu từ các bộ cụm từ' : 'Gồm tất cả các từ bạn đã đánh dấu từ các học phần'}</p>
            </div>
            <div class="set-card-footer">
                <span class="set-card-count text-starred-count">⭐ <strong>${totalStarredItems}</strong> ${isPhrase ? 'cụm cần ôn' : 'từ cần ôn'}</span>
                <div class="set-card-actions">
                    ${isPhrase ? `<button class="btn btn-sm btn-outline" onclick="event.stopPropagation(); openStarredPhraseHubSet(true)" title="Mở chế độ Luyện cụm & Viết câu AI">🧠 Luyện AI</button>` : ''}
                    <button class="btn btn-sm btn-practice-starred" onclick="event.stopPropagation(); ${isPhrase ? 'openStarredPhraseHubSet(false)' : 'openStarredHubSet()'}">
                        Luyện ngay 🚀
                    </button>
                </div>
            </div>
        `;
        listEl.appendChild(hubCard);
    }

    filtered.forEach(({ set, originalIndex }) => {
        const folderName = set.folder || 'Chưa phân loại';
        const fMeta = getFolderMeta(folderName);
        const card = document.createElement('div');
        card.className = `set-card ${isPhrase ? 'phrase-set-card' : ''}`;
        card.onclick = () => openSet(originalIndex);
        card.innerHTML = `
            <div>
                <div class="set-card-meta flex-between" style="gap: 6px;">
                    <span class="set-card-folder" style="color: ${fMeta.color}; background: ${fMeta.color}15; border: 1px solid ${fMeta.color}35;">
                        ${fMeta.icon} ${escapeHtml(folderName)}
                    </span>
                    ${isPhrase ? '<span class="badge-phrase-type">🧩 Cụm từ</span>' : ''}
                </div>
                <h3 class="set-card-title">${escapeHtml(set.title)}</h3>
            </div>
            <div class="set-card-footer">
                <span class="set-card-count">${isPhrase ? '🧩' : '📚'} <strong>${set.words.length}</strong> ${isPhrase ? 'cụm từ' : 'thuật ngữ'}</span>
                <div class="set-card-actions">
                    ${isPhrase ? `<button class="btn btn-primary btn-sm" onclick="event.stopPropagation(); openPhraseAISet(${originalIndex})" title="Mở ngay phần Luyện cụm từ & Viết câu AI">🧠 Luyện AI</button>` : ''}
                    <button class="btn btn-outline btn-sm" onclick="event.stopPropagation(); openEditSetModal(${originalIndex})" title="Đổi tên / Chuyển thư mục">Sửa</button>
                    <button class="btn btn-ghost btn-sm" onclick="event.stopPropagation(); openDeleteSetModal(${originalIndex})" title="Xóa ${isPhrase ? 'bộ cụm từ' : 'học phần'}" style="color: var(--danger);">Xóa</button>
                </div>
            </div>
        `;
        listEl.appendChild(card);
    });
}

function renderSetsCards() {
    renderCardsByKind('vocab');
}

function renderPhraseSetsCards() {
    renderCardsByKind('phrase');
}

window.filterSets = function() {
    renderSetsCards();
};

window.filterPhraseSets = function() {
    renderPhraseSetsCards();
};

// ==========================================
// FOLDERS OVERVIEW (LIST OF ALL FOLDERS)
// ==========================================
function renderFoldersCards() {
    const foldersList = document.getElementById('foldersList');
    const emptyState = document.getElementById('emptyFoldersState');
    const searchQuery = (document.getElementById('folderSearchInput')?.value || '').trim().toLowerCase();
    foldersList.innerHTML = '';

    const filtered = folderData.filter(folder => {
        return !searchQuery || folder.name.toLowerCase().includes(searchQuery);
    });

    if (filtered.length === 0) {
        foldersList.style.display = 'none';
        if (emptyState) emptyState.style.display = 'block';
        return;
    }

    foldersList.style.display = 'grid';
    if (emptyState) emptyState.style.display = 'none';

    filtered.forEach(folder => {
        const setsInFolder = appData.filter(s => s.folder === folder.name);
        const vocabInFolder = setsInFolder.filter(s => !isPhraseSet(s)).length;
        const phraseInFolder = setsInFolder.filter(s => isPhraseSet(s)).length;
        const totalWords = setsInFolder.reduce((sum, s) => sum + s.words.length, 0);
        const folderMetaText = phraseInFolder > 0
            ? `${vocabInFolder} học phần • ${phraseInFolder} cụm từ • ${totalWords} mục`
            : `${setsInFolder.length} học phần • ${totalWords} từ vựng`;

        const folderCard = document.createElement('div');
        folderCard.className = 'folder-card';
        folderCard.style.setProperty('--folder-accent', folder.color);
        folderCard.style.setProperty('--folder-icon-bg', `${folder.color}18`);
        folderCard.style.setProperty('--folder-icon-border', `${folder.color}35`);

        // Clicking card opens the folder explorer view (like Windows Explorer!)
        folderCard.onclick = () => openFolderContents(folder.name);

        folderCard.innerHTML = `
            <div>
                <div class="folder-card-header">
                    <div class="folder-icon">${folder.icon || '📁'}</div>
                    <div style="flex: 1; min-width: 0;">
                        <div class="folder-name" title="${escapeHtml(folder.name)}">
                            ${escapeHtml(folder.name)}
                        </div>
                        <div class="folder-count-badge">${folderMetaText}</div>
                    </div>
                </div>
            </div>
            <div class="folder-card-footer">
                <span class="folder-open-hint">
                    Mở thư mục ➔
                </span>
                <div style="display: flex; gap: 6px;" onclick="event.stopPropagation();">
                    <button class="btn btn-outline btn-sm" onclick="openEditFolderModal('${escapeJsString(folder.name)}')" title="Đổi tên, màu sắc, biểu tượng">
                        ✏️ Sửa
                    </button>
                    <button class="btn btn-secondary btn-sm" onclick="openFolderManageModal('${escapeJsString(folder.name)}')" title="Thêm học phần vào thư mục này">
                        ⚙️ Thêm
                    </button>
                    ${folder.name !== 'Chưa phân loại' ? `
                        <button class="btn btn-ghost btn-sm" onclick="deleteFolder('${escapeJsString(folder.name)}')" style="color: var(--danger);" title="Xóa thư mục">
                            🗑️
                        </button>
                    ` : ''}
                </div>
            </div>
        `;
        foldersList.appendChild(folderCard);
    });
}

window.filterFolders = function() {
    renderFoldersCards();
};

// ==========================================
// FOLDER CONTENTS EXPLORER (WINDOWS STYLE)
// ==========================================
window.openFolderContents = function(folderName) {
    currentOpenedFolder = folderName;
    document.getElementById('foldersOverview').style.display = 'none';
    document.getElementById('folderContentsView').style.display = 'block';

    // Clear inner search
    const innerSearch = document.getElementById('folderInnerSearchInput');
    if (innerSearch) innerSearch.value = '';

    renderFolderContentsView();
    saveNavState();
};

window.closeFolderContents = function() {
    currentOpenedFolder = null;
    document.getElementById('foldersOverview').style.display = 'block';
    document.getElementById('folderContentsView').style.display = 'none';
    renderFoldersCards();
    saveNavState();
};

function renderFolderContentsView() {
    if (!currentOpenedFolder) {
        closeFolderContents();
        return;
    }

    const folder = getFolderMeta(currentOpenedFolder);

    // 1. Update Breadcrumb
    document.getElementById('explorerFolderIcon').textContent = folder.icon;
    document.getElementById('explorerFolderName').textContent = folder.name;

    // 2. Update Banner Card
    const banner = document.getElementById('folderExplorerBanner');
    banner.style.setProperty('--folder-accent', folder.color);
    banner.style.setProperty('--folder-icon-bg', `${folder.color}20`);
    banner.style.setProperty('--folder-icon-border', `${folder.color}45`);

    const bannerIcon = document.getElementById('folderBannerIcon');
    bannerIcon.textContent = folder.icon;
    bannerIcon.style.color = folder.color;

    document.getElementById('folderBannerTitle').textContent = folder.name;

    // Delete button inside banner (hidden if Chưa phân loại)
    const deleteBannerBtn = document.getElementById('btnDeleteFolderInBanner');
    if (deleteBannerBtn) {
        deleteBannerBtn.style.display = folder.name === 'Chưa phân loại' ? 'none' : 'inline-flex';
    }

    // 3. Find sets inside this folder
    const allSetsInFolder = [];
    appData.forEach((set, originalIndex) => {
        if (set.folder === folder.name) {
            allSetsInFolder.push({ set, originalIndex });
        }
    });

    const totalWords = allSetsInFolder.reduce((sum, item) => sum + item.set.words.length, 0);
    document.getElementById('folderBannerSetCount').textContent = `${allSetsInFolder.length} học phần`;
    document.getElementById('folderBannerWordCount').textContent = `${totalWords} từ vựng`;

    // 4. Filter by inner search
    const searchQuery = (document.getElementById('folderInnerSearchInput')?.value || '').trim().toLowerCase();
    const filteredSets = allSetsInFolder.filter(item => {
        return !searchQuery || item.set.title.toLowerCase().includes(searchQuery);
    });

    const countBadge = document.getElementById('folderInnerCountBadge');
    if (countBadge) {
        countBadge.textContent = `${filteredSets.length} học phần`;
    }

    const setsGrid = document.getElementById('folderSetsList');
    const emptyState = document.getElementById('folderSetsEmptyState');
    setsGrid.innerHTML = '';

    if (filteredSets.length === 0) {
        setsGrid.style.display = 'none';
        emptyState.style.display = 'block';
        document.getElementById('folderEmptyIcon').textContent = folder.icon || '📂';
        return;
    }

    setsGrid.style.display = 'grid';
    emptyState.style.display = 'none';

    filteredSets.forEach(({ set, originalIndex }) => {
        const isPhrase = isPhraseSet(set);
        const card = document.createElement('div');
        card.className = `set-card ${isPhrase ? 'phrase-set-card' : ''}`;
        card.onclick = () => openSet(originalIndex);
        card.innerHTML = `
            <div>
                <div class="set-card-meta flex-between" style="gap: 6px;">
                    <span class="set-card-folder" style="color: ${folder.color}; background: ${folder.color}15; border: 1px solid ${folder.color}35;">
                        ${folder.icon} ${escapeHtml(folder.name)}
                    </span>
                    <span class="${isPhrase ? 'badge-phrase-type' : 'badge-vocab-type'}">${isPhrase ? '🧩 Cụm từ' : '📚 Từ vựng'}</span>
                </div>
                <h3 class="set-card-title">${escapeHtml(set.title)}</h3>
            </div>
            <div class="set-card-footer">
                <span class="set-card-count">${isPhrase ? '🧩' : '📚'} <strong>${set.words.length}</strong> ${isPhrase ? 'cụm từ' : 'thuật ngữ'}</span>
                <div class="set-card-actions">
                    ${isPhrase ? `<button class="btn btn-primary btn-sm" onclick="event.stopPropagation(); openPhraseAISet(${originalIndex})" title="Luyện cụm & Viết câu AI">🧠 Luyện AI</button>` : ''}
                    <button class="btn btn-outline btn-sm" onclick="event.stopPropagation(); openEditSetModal(${originalIndex})" title="Đổi tên / Chuyển thư mục">Sửa</button>
                    <button class="btn btn-ghost btn-sm" onclick="event.stopPropagation(); removeSetFromFolder(${originalIndex})" title="Gỡ khỏi thư mục này">Gỡ</button>
                    <button class="btn btn-ghost btn-sm" onclick="event.stopPropagation(); openDeleteSetModal(${originalIndex})" title="Xóa" style="color: var(--danger);">Xóa</button>
                </div>
            </div>
        `;
        setsGrid.appendChild(card);
    });
}

window.filterInnerFolderSets = function() {
    renderFolderContentsView();
};

window.createNewSetInCurrentFolder = function() {
    openCreateSetView(currentOpenedFolder, null, 'vocab');
};

window.createNewPhraseSetInCurrentFolder = function() {
    openCreateSetView(currentOpenedFolder, null, 'phrase');
};

window.removeSetFromFolder = function(setIndex) {
    if (confirm(`Gỡ học phần "${appData[setIndex].title}" khỏi thư mục "${currentOpenedFolder}"? (Học phần sẽ được chuyển về "Chưa phân loại")`)) {
        appData[setIndex].folder = 'Chưa phân loại';
        saveAppData();
        renderFolderContentsView();
    }
};

window.testCurrentFolderSets = function() {
    const indicesInFolder = [];
    appData.forEach((set, index) => {
        if (set.folder === currentOpenedFolder && set.words.length > 0) {
            indicesInFolder.push(index);
        }
    });

    if (indicesInFolder.length === 0) {
        alert(`Thư mục "${currentOpenedFolder}" chưa có từ vựng nào để kiểm tra!`);
        return;
    }

    activeTestState.selectedSetIndices = indicesInFolder;
    navigateTo('test');
};

window.openEditCurrentFolderModal = function() {
    if (currentOpenedFolder) {
        openEditFolderModal(currentOpenedFolder);
    }
};

window.deleteCurrentFolder = function() {
    if (currentOpenedFolder) {
        deleteFolder(currentOpenedFolder);
    }
};

// ==========================================
// FOLDER CREATION & EDIT MODAL LOGIC
// ==========================================
window.openCreateFolderModal = function() {
    folderModalEditingName = null;
    folderModalSelectedIcon = '📁';
    folderModalSelectedColor = '#3b82f6';

    document.getElementById('folderModalTitle').textContent = '📁 Tạo thư mục mới';
    document.getElementById('folderModalNameInput').value = '';
    document.getElementById('folderCustomIconInput').value = '';
    document.getElementById('folderCustomColorInput').value = '#3b82f6';
    document.getElementById('btnSaveFolderModal').textContent = 'Tạo thư mục';

    renderFolderModalControls();
    updateFolderModalPreview();
    document.getElementById('editFolderModal').style.display = 'flex';
    document.getElementById('folderModalNameInput').focus();
};

window.openEditFolderModal = function(folderName) {
    folderModalEditingName = folderName;
    const meta = getFolderMeta(folderName);
    folderModalSelectedIcon = meta.icon || '📁';
    folderModalSelectedColor = meta.color || '#3b82f6';

    document.getElementById('folderModalTitle').textContent = `✏️ Chỉnh sửa thư mục: ${folderName}`;
    document.getElementById('folderModalNameInput').value = folderName;
    document.getElementById('folderCustomIconInput').value = PRESET_FOLDER_ICONS.includes(meta.icon) ? '' : meta.icon;
    document.getElementById('folderCustomColorInput').value = meta.color || '#3b82f6';
    document.getElementById('btnSaveFolderModal').textContent = 'Lưu thay đổi';

    renderFolderModalControls();
    updateFolderModalPreview();
    document.getElementById('editFolderModal').style.display = 'flex';
    document.getElementById('folderModalNameInput').focus();
};

window.closeFolderEditModal = function() {
    document.getElementById('editFolderModal').style.display = 'none';
    folderModalEditingName = null;
};

function renderFolderModalControls() {
    // 1. Render Icon Grid
    const iconGrid = document.getElementById('folderIconGrid');
    iconGrid.innerHTML = '';
    PRESET_FOLDER_ICONS.forEach(icon => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `icon-item-btn ${icon === folderModalSelectedIcon ? 'selected' : ''}`;
        btn.textContent = icon;
        btn.onclick = () => selectFolderModalIcon(icon);
        iconGrid.appendChild(btn);
    });

    // 2. Render Color Swatches
    const colorGrid = document.getElementById('folderColorSwatches');
    colorGrid.innerHTML = '';
    PRESET_FOLDER_COLORS.forEach(c => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `color-swatch-btn ${c.hex.toLowerCase() === folderModalSelectedColor.toLowerCase() ? 'selected' : ''}`;
        btn.style.backgroundColor = c.hex;
        btn.title = c.name;
        btn.textContent = c.hex.toLowerCase() === folderModalSelectedColor.toLowerCase() ? '✓' : '';
        btn.onclick = () => selectFolderModalColor(c.hex);
        colorGrid.appendChild(btn);
    });
}

window.selectFolderModalIcon = function(icon) {
    folderModalSelectedIcon = icon;
    document.getElementById('folderCustomIconInput').value = '';
    renderFolderModalControls();
    updateFolderModalPreview();
};

window.handleCustomIconInput = function(val) {
    const clean = val.trim();
    if (clean) {
        folderModalSelectedIcon = clean;
    } else {
        folderModalSelectedIcon = '📁';
    }
    renderFolderModalControls();
    updateFolderModalPreview();
};

window.selectFolderModalColor = function(hex) {
    folderModalSelectedColor = hex;
    document.getElementById('folderCustomColorInput').value = hex;
    renderFolderModalControls();
    updateFolderModalPreview();
};

window.handleCustomColorChange = function(hex) {
    folderModalSelectedColor = hex;
    renderFolderModalControls();
    updateFolderModalPreview();
};

window.updateFolderModalPreview = function() {
    const inputName = document.getElementById('folderModalNameInput').value.trim() || 'Tên thư mục';
    document.getElementById('folderPreviewName').textContent = inputName;
    document.getElementById('folderPreviewIcon').textContent = folderModalSelectedIcon;

    const previewCard = document.getElementById('folderModalPreviewCard');
    previewCard.style.setProperty('--folder-preview-accent', folderModalSelectedColor);

    const previewIcon = document.getElementById('folderPreviewIcon');
    previewIcon.style.backgroundColor = `${folderModalSelectedColor}18`;
    previewIcon.style.borderColor = `${folderModalSelectedColor}35`;
    previewIcon.style.color = folderModalSelectedColor;

    // Count info
    let countText = '0 học phần • 0 từ';
    if (folderModalEditingName) {
        const setsCount = appData.filter(s => s.folder === folderModalEditingName).length;
        const wordsCount = appData.filter(s => s.folder === folderModalEditingName).reduce((sum, s) => sum + s.words.length, 0);
        countText = `${setsCount} học phần • ${wordsCount} từ`;
    }
    document.getElementById('folderPreviewMeta').textContent = countText;
};

window.saveFolderModalData = function() {
    const nameInput = document.getElementById('folderModalNameInput');
    const newName = nameInput.value.trim();

    if (!newName) {
        alert("Vui lòng nhập tên thư mục!");
        nameInput.focus();
        return;
    }

    // CREATE MODE
    if (folderModalEditingName === null) {
        if (folderData.some(f => f.name.toLowerCase() === newName.toLowerCase())) {
            alert(`Thư mục "${newName}" đã tồn tại! Vui lòng chọn tên khác.`);
            nameInput.focus();
            return;
        }

        folderData.push({
            name: newName,
            color: folderModalSelectedColor,
            icon: folderModalSelectedIcon
        });
        saveFolderData();
        closeFolderEditModal();
        renderLibrary();
        return;
    }

    // EDIT MODE
    const oldName = folderModalEditingName;
    const isNameChanged = oldName.toLowerCase() !== newName.toLowerCase();

    if (isNameChanged && folderData.some(f => f.name.toLowerCase() === newName.toLowerCase())) {
        alert(`Tên thư mục "${newName}" đã tồn tại! Vui lòng chọn tên khác.`);
        nameInput.focus();
        return;
    }

    // Prevent renaming "Chưa phân loại" to something else if preferred
    if (oldName === 'Chưa phân loại' && isNameChanged) {
        alert('Không thể đổi tên thư mục mặc định "Chưa phân loại", nhưng bạn có thể đổi màu sắc và biểu tượng.');
        return;
    }

    // Update folder object in folderData
    const folderObj = folderData.find(f => f.name === oldName);
    if (folderObj) {
        folderObj.name = newName;
        folderObj.color = folderModalSelectedColor;
        folderObj.icon = folderModalSelectedIcon;
    }

    // If name changed, update all sets in appData!
    if (isNameChanged) {
        appData.forEach(set => {
            if (set.folder === oldName) {
                set.folder = newName;
            }
        });
        saveAppData();

        if (currentOpenedFolder === oldName) {
            currentOpenedFolder = newName;
        }
    }

    saveFolderData();
    closeFolderEditModal();
    renderLibrary();
};

window.createNewFolder = function() {
    openCreateFolderModal();
};

// ==========================================
// CREATE SET STUDIO LOGIC
// ==========================================

const WORD_TEMPLATES = {
    contracts: {
        title: "TOEIC: Hợp đồng & Pháp lý (Contracts)",
        words: [
            { eng: "abide by", type: "v", vie: "tuân theo, chịu theo" },
            { eng: "agreement", type: "n", vie: "hợp đồng, thỏa thuận" },
            { eng: "assurance", type: "n", vie: "sự cam đoan, bảo đảm" },
            { eng: "cancellation", type: "n", vie: "sự hủy bỏ" },
            { eng: "determine", type: "v", vie: "xác định, quyết định" },
            { eng: "engage", type: "v", vie: "tham gia, cam kết" },
            { eng: "establish", type: "v", vie: "thiết lập, thành lập" },
            { eng: "obligate", type: "v", vie: "bắt buộc, ép buộc" },
            { eng: "party", type: "n", vie: "bên tham gia hợp đồng" },
            { eng: "provision", type: "n", vie: "điều khoản, dự phòng" }
        ]
    },
    marketing: {
        title: "TOEIC: Tiếp thị & Quảng cáo (Marketing)",
        words: [
            { eng: "attract", type: "v", vie: "thu hút, hấp dẫn" },
            { eng: "compare", type: "v", vie: "so sánh" },
            { eng: "competition", type: "n", vie: "sự cạnh tranh" },
            { eng: "consume", type: "v", vie: "tiêu thụ, tiêu dùng" },
            { eng: "convince", type: "v", vie: "thuyết phục" },
            { eng: "currently", type: "adv", vie: "hiện tại, hiện nay" },
            { eng: "fad", type: "n", vie: "mốt nhất thời" },
            { eng: "inspire", type: "v", vie: "truyền cảm hứng" },
            { eng: "persuasion", type: "n", vie: "sự thuyết phục" },
            { eng: "productive", type: "adj", vie: "năng suất, hiệu quả" }
        ]
    },
    office: {
        title: "TOEIC: Văn phòng & Hội họp (Office Life)",
        words: [
            { eng: "agenda", type: "n", vie: "chương trình nghị sự, lịch trình" },
            { eng: "colleague", type: "n", vie: "đồng nghiệp" },
            { eng: "deadline", type: "n", vie: "hạn chót hoàn thành" },
            { eng: "equipment", type: "n", vie: "trang thiết bị máy móc" },
            { eng: "facilitate", type: "v", vie: "tạo điều kiện thuận lợi" },
            { eng: "implement", type: "v", vie: "thực thi, triển khai" },
            { eng: "schedule", type: "n", vie: "lịch trình công tác" },
            { eng: "supervise", type: "v", vie: "giám sát, quản lý" },
            { eng: "task", type: "n", vie: "nhiệm vụ, công việc" },
            { eng: "verify", type: "v", vie: "xác minh, kiểm chứng" }
        ]
    },
    shopping: {
        title: "TOEIC: Mua sắm & Bảo hành (Shopping & Warranty)",
        words: [
            { eng: "bargain", type: "n", vie: "món hời, giá rẻ" },
            { eng: "bear", type: "v", vie: "chịu đựng, gánh vác" },
            { eng: "checkout", type: "n", vie: "quầy thanh toán tiền" },
            { eng: "comfort", type: "n", vie: "sự thoải mái, tiện nghi" },
            { eng: "expand", type: "v", vie: "mở rộng quy mô" },
            { eng: "explore", type: "v", vie: "thăm dò, khám phá" },
            { eng: "item", type: "n", vie: "món đồ, mặt hàng" },
            { eng: "mandatory", type: "adj", vie: "bắt buộc theo quy định" },
            { eng: "merchandise", type: "n", vie: "hàng hóa thương mại" },
            { eng: "refund", type: "n", vie: "tiền hoàn lại, tiền trả lại" }
        ]
    },
    phrasalVerbs: {
        title: "TOEIC Phrases: Cụm Động Từ Thông Dụng (Phrasal Verbs)",
        setType: "phrase",
        words: [
            { eng: "abide by", pattern: "+ N", type: "phr", vie: "tuân thủ theo (luật lệ, hợp đồng)" },
            { eng: "carry out", pattern: "+ N", type: "phr", vie: "tiến hành, thực hiện" },
            { eng: "put off", pattern: "+ Ving / N", type: "phr", vie: "trì hoãn" },
            { eng: "call off", pattern: "+ N", type: "phr", vie: "hủy bỏ" },
            { eng: "look forward to", pattern: "+ Ving / N", type: "phr", vie: "mong chờ, trông đợi" },
            { eng: "comply with", pattern: "+ N", type: "phr", vie: "tuân theo quy định" },
            { eng: "turn down", pattern: "+ sb/sth", type: "phr", vie: "từ chối (lời mời, đề nghị)" },
            { eng: "take over", pattern: "+ N", type: "phr", vie: "tiếp quản, đảm nhận" },
            { eng: "account for", pattern: "+ N", type: "phr", vie: "chiếm (bao nhiêu %), giải thích" },
            { eng: "run out of", pattern: "+ N", type: "phr", vie: "hết, cạn kiệt" }
        ]
    },
    businessCollocations: {
        title: "TOEIC Collocations: Cụm Từ Công Sở & Hợp Đồng",
        setType: "phrase",
        words: [
            { eng: "make a decision", pattern: "+ to V", type: "col", vie: "đưa ra quyết định" },
            { eng: "reach an agreement", type: "col", vie: "đạt được thỏa thuận" },
            { eng: "meet the deadline", type: "col", vie: "kịp thời hạn chót" },
            { eng: "take into account", pattern: "+ N", type: "col", vie: "xem xét, cân nhắc kỹ" },
            { eng: "in charge of", pattern: "+ N / Ving", type: "prep", vie: "phụ trách, chịu trách nhiệm" },
            { eng: "get promoted", type: "phr", vie: "được thăng chức" },
            { eng: "attend a conference", type: "col", vie: "tham dự hội nghị" },
            { eng: "sign a contract", type: "col", vie: "ký kết hợp đồng" },
            { eng: "submit a report", type: "col", vie: "nộp báo cáo" },
            { eng: "on behalf of", pattern: "+ sb", type: "prep", vie: "thay mặt cho ai đó" }
        ]
    }
};

let createSetRowIdCounter = 0;
let createSetRows = [];
let editingSetIndex = null; // null = create new, number = edit existing set
let createSetType = 'vocab'; // 'vocab' | 'phrase'

function updateCreateSetTypeUI() {
    const isPhrase = createSetType === 'phrase';
    document.getElementById('createTypeBtnVocab')?.classList.toggle('active', !isPhrase);
    document.getElementById('createTypeBtnPhrase')?.classList.toggle('active', isPhrase);

    const isEditing = editingSetIndex !== null && appData[editingSetIndex];
    const mainHeading = document.getElementById('createSetMainHeading');
    const saveBtn = document.getElementById('btnSaveCreatedSet');
    const titleLabel = document.getElementById('newSetTitleLabel');
    const titleInput = document.getElementById('newSetTitleInput');
    const chipsContainer = document.getElementById('createSetSuggestionChips');

    if (mainHeading) {
        mainHeading.textContent = isEditing
            ? (isPhrase ? '✏️ Chỉnh sửa bộ cụm từ' : '✏️ Chỉnh sửa học phần')
            : (isPhrase ? '🧩 Tạo bộ cụm từ mới' : '✨ Tạo học phần mới');
    }
    if (saveBtn) {
        saveBtn.textContent = isEditing
            ? '💾 Lưu thay đổi'
            : (isPhrase ? '🚀 Hoàn tất & Tạo bộ cụm từ' : '🚀 Hoàn tất & Tạo học phần');
    }
    if (titleLabel) {
        titleLabel.innerHTML = `${isPhrase ? 'Tiêu đề bộ cụm từ' : 'Tiêu đề học phần'} <span class="required">*</span>`;
    }
    if (titleInput) {
        titleInput.placeholder = isPhrase
            ? 'Ví dụ: Collocations Công sở & Hợp đồng TOEIC...'
            : 'Ví dụ: TOEIC 600+ Hợp đồng & Đàm phán...';
    }
    if (chipsContainer) {
        const chips = isPhrase
            ? [
                { label: 'Phrasal Verbs TOEIC', val: 'Phrasal Verbs TOEIC Thông Dụng' },
                { label: 'Collocations Công sở', val: 'Collocations Văn Phòng & Hợp Đồng' },
                { label: 'Cụm Giới từ Part 5', val: 'Cụm Giới Từ TOEIC Part 5' },
                { label: 'TOEIC Writing Cụm Từ', val: 'Cụm Từ Trọng Tâm TOEIC Writing' }
            ]
            : [
                { label: 'TOEIC Part 5 & 6', val: 'TOEIC Part 5 & 6 Căn Bản' },
                { label: 'Hợp đồng & Pháp lý', val: 'TOEIC Từ vựng Hợp đồng & Pháp lý' },
                { label: 'Văn phòng & Công sở', val: 'Từ vựng Văn phòng & Giao tiếp Công sở' },
                { label: 'Marketing & Quảng cáo', val: 'Tiếng Anh Tiếp thị & Quảng cáo' },
                { label: 'IELTS Essential', val: 'IELTS Academic Essential Words' }
            ];
        chipsContainer.innerHTML = '<span class="suggestion-chip-label">Gợi ý nhanh:</span>' +
            chips.map(c => `<button type="button" class="chip" onclick="applyTitleSuggestion('${escapeJsString(c.val)}')">${escapeHtml(c.label)}</button>`).join('');
    }
}

window.setCreateSetType = function(type) {
    createSetType = type === 'phrase' ? 'phrase' : 'vocab';
    updateCreateSetTypeUI();
    renderCreateSetWordRows();
};

window.createNewSet = function() {
    const defaultType = currentLibraryTab === 'phrases' ? 'phrase' : 'vocab';
    openCreateSetView(currentOpenedFolder || null, null, defaultType);
};

window.createNewPhraseSet = function() {
    openCreateSetView(currentOpenedFolder || null, null, 'phrase');
};

window.openCreateSetView = function(preselectedFolder = null, editIndex = null, forcedType = null) {
    editingSetIndex = (editIndex !== null && !isVirtualHubIndex(editIndex)) ? editIndex : null;
    createSetRows = [];
    createSetRowIdCounter = 0;

    const titleInput = document.getElementById('newSetTitleInput');
    const descInput = document.getElementById('newSetDescInput');
    const folderSelect = document.getElementById('newSetFolderSelect');

    // Populate folders dropdown
    folderSelect.innerHTML = '';
    folderData.forEach(folder => {
        const fName = typeof folder === 'string' ? folder : folder.name;
        const fIcon = typeof folder === 'string' ? '📁' : (folder.icon || '📁');
        folderSelect.innerHTML += `<option value="${escapeHtml(fName)}">${fIcon} ${escapeHtml(fName)}</option>`;
    });

    let targetFolder = preselectedFolder || 'Chưa phân loại';

    if (editingSetIndex !== null && appData[editingSetIndex]) {
        const set = appData[editingSetIndex];
        createSetType = forcedType || (isPhraseSet(set) ? 'phrase' : 'vocab');
        titleInput.value = set.title || '';
        descInput.value = set.description || '';
        targetFolder = set.folder || 'Chưa phân loại';

        // Load existing words
        if (set.words && set.words.length > 0) {
            set.words.forEach(w => {
                createSetRowIdCounter++;
                createSetRows.push({
                    id: createSetRowIdCounter,
                    eng: w.eng || '',
                    pattern: w.pattern || '',
                    type: w.type || '',
                    vie: w.vie || '',
                    starred: !!w.starred
                });
            });
        } else {
            for (let i = 0; i < 4; i++) {
                createSetRowIdCounter++;
                createSetRows.push({ id: createSetRowIdCounter, eng: '', pattern: '', type: '', vie: '' });
            }
        }
    } else {
        createSetType = forcedType === 'phrase' ? 'phrase' : 'vocab';
        titleInput.value = '';
        descInput.value = '';

        // Default 4 empty rows
        for (let i = 0; i < 4; i++) {
            createSetRowIdCounter++;
            createSetRows.push({ id: createSetRowIdCounter, eng: '', pattern: '', type: '', vie: '' });
        }
    }

    folderSelect.value = targetFolder;
    updateCreateSetTypeUI();

    navigateTo('createSet');
    renderCreateSetWordRows();
    setTimeout(() => {
        if (!titleInput.value) titleInput.focus();
    }, 80);
};

function renderCreateSetWordRows() {
    const container = document.getElementById('createSetWordRowsList');
    container.innerHTML = '';
    const isPhrase = createSetType === 'phrase';

    const badge = document.getElementById('createSetCardCountBadge');
    badge.textContent = `${createSetRows.length} ${isPhrase ? 'thẻ cụm từ' : 'thẻ từ vựng'}`;

    createSetRows.forEach((row, index) => {
        const card = document.createElement('div');
        card.className = 'create-word-card';
        card.setAttribute('data-row-id', row.id);
        card.innerHTML = `
            <div class="create-word-card-header">
                <span class="create-word-number">${index + 1}</span>
                <div class="create-word-card-tools">
                    <button type="button" class="icon-btn-sm" onclick="speakCreateWordRow(${row.id})" title="Nghe phát âm">🔊</button>
                    <button type="button" class="icon-btn-sm" onclick="moveCreateWordRow(${row.id}, -1)" ${index === 0 ? 'disabled style="opacity:0.3;cursor:default;"' : ''} title="Di chuyển lên">↑</button>
                    <button type="button" class="icon-btn-sm" onclick="moveCreateWordRow(${row.id}, 1)" ${index === createSetRows.length - 1 ? 'disabled style="opacity:0.3;cursor:default;"' : ''} title="Di chuyển xuống">↓</button>
                    <button type="button" class="icon-btn-sm text-danger" onclick="deleteCreateWordRow(${row.id})" title="Xóa thẻ này">🗑️</button>
                </div>
            </div>
            <div class="create-word-card-inputs">
                <div class="create-input-group col-eng">
                    <input type="text" class="create-word-input input-eng" placeholder="${isPhrase ? 'Ví dụ: comply with, it might be a good idea to...' : 'Ví dụ: enjoy, anticipate...'}" value="${escapeHtml(row.eng)}" oninput="handleCreateWordInput(${row.id}, 'eng', this.value)" autocomplete="off">
                    <span class="create-input-label">${isPhrase ? 'CỤM TỪ / COLLOCATION (TIẾNG ANH)' : 'THUẬT NGỮ (TIẾNG ANH)'}</span>
                </div>
                <div class="create-input-group col-pattern">
                    <input type="text" class="create-word-input input-pattern" placeholder="+ V, + Ving, + to V..." value="${escapeHtml(row.pattern || '')}" oninput="handleCreateWordInput(${row.id}, 'pattern', this.value)" autocomplete="off">
                    <div class="quick-type-mini-chips">
                        ${PATTERN_QUICK_CHIPS.map(chip => `<span onclick="setRowPattern(${row.id}, '${escapeJsString(chip)}')">${escapeHtml(chip)}</span>`).join('')}
                    </div>
                    <span class="create-input-label">CẤU TRÚC ĐI KÈM</span>
                </div>
                <div class="create-input-group col-type">
                    <input type="text" class="create-word-input input-type text-center" placeholder="${isPhrase ? 'phr, col...' : 'n, v, adj...'}" value="${escapeHtml(row.type)}" oninput="handleCreateWordInput(${row.id}, 'type', this.value)" autocomplete="off">
                    <div class="quick-type-mini-chips">
                        ${isPhrase
                            ? `<span onclick="setRowType(${row.id}, 'phr')">phr</span><span onclick="setRowType(${row.id}, 'col')">col</span><span onclick="setRowType(${row.id}, 'idm')">idm</span><span onclick="setRowType(${row.id}, 'prep')">prep</span>`
                            : `<span onclick="setRowType(${row.id}, 'n')">n</span><span onclick="setRowType(${row.id}, 'v')">v</span><span onclick="setRowType(${row.id}, 'adj')">adj</span><span onclick="setRowType(${row.id}, 'adv')">adv</span>`
                        }
                    </div>
                    <span class="create-input-label">${isPhrase ? 'DẠNG CỤM' : 'LOẠI TỪ'}</span>
                </div>
                <div class="create-input-group col-vie">
                    <input type="text" class="create-word-input input-vie" placeholder="Nhập nghĩa tiếng Việt..." value="${escapeHtml(row.vie)}" oninput="handleCreateWordInput(${row.id}, 'vie', this.value)" onkeydown="handleCreateWordKeydown(event, ${row.id})" autocomplete="off">
                    <span class="create-input-label">ĐỊNH NGHĨA (TIẾNG VIỆT)</span>
                </div>
            </div>
        `;
        container.appendChild(card);
    });
}

window.handleCreateWordInput = function(id, field, value) {
    const row = createSetRows.find(r => r.id === id);
    if (row) {
        row[field] = value;
    }
};

window.handleCreateWordKeydown = function(event, id) {
    if (event.key === 'Enter') {
        event.preventDefault();
        const index = createSetRows.findIndex(r => r.id === id);
        if (index === createSetRows.length - 1) {
            addCreateSetRow(true);
        } else {
            const nextRow = createSetRows[index + 1];
            const nextInput = document.querySelector(`.create-word-card[data-row-id="${nextRow.id}"] .input-eng`);
            nextInput?.focus();
        }
    } else if (event.key === 'Tab' && !event.shiftKey) {
        const index = createSetRows.findIndex(r => r.id === id);
        if (index === createSetRows.length - 1) {
            event.preventDefault();
            addCreateSetRow(true);
        }
    }
};

window.addCreateSetRow = function(focus = false) {
    createSetRowIdCounter++;
    const newId = createSetRowIdCounter;
    createSetRows.push({ id: newId, eng: '', pattern: '', type: '', vie: '' });
    renderCreateSetWordRows();

    if (focus) {
        setTimeout(() => {
            const input = document.querySelector(`.create-word-card[data-row-id="${newId}"] .input-eng`);
            input?.focus();
        }, 50);
    }
};

window.addMultipleCreateSetRows = function(count = 5) {
    for (let i = 0; i < count; i++) {
        createSetRowIdCounter++;
        createSetRows.push({ id: createSetRowIdCounter, eng: '', pattern: '', type: '', vie: '' });
    }
    renderCreateSetWordRows();
};

window.deleteCreateWordRow = function(id) {
    createSetRows = createSetRows.filter(r => r.id !== id);
    if (createSetRows.length === 0) {
        createSetRowIdCounter++;
        createSetRows.push({ id: createSetRowIdCounter, eng: '', pattern: '', type: '', vie: '' });
    }
    renderCreateSetWordRows();
};

window.moveCreateWordRow = function(id, delta) {
    const index = createSetRows.findIndex(r => r.id === id);
    if (index === -1) return;
    const newIndex = index + delta;
    if (newIndex < 0 || newIndex >= createSetRows.length) return;

    const temp = createSetRows[index];
    createSetRows[index] = createSetRows[newIndex];
    createSetRows[newIndex] = temp;

    renderCreateSetWordRows();
};

window.setRowType = function(id, type) {
    const row = createSetRows.find(r => r.id === id);
    if (row) {
        row.type = type;
        const input = document.querySelector(`.create-word-card[data-row-id="${id}"] .input-type`);
        if (input) input.value = type;
    }
};

window.setRowPattern = function(id, pattern) {
    const row = createSetRows.find(r => r.id === id);
    if (row) {
        row.pattern = pattern;
        const input = document.querySelector(`.create-word-card[data-row-id="${id}"] .input-pattern`);
        if (input) input.value = pattern;
    }
};

window.speakCreateWordRow = function(id) {
    const row = createSetRows.find(r => r.id === id);
    if (row && row.eng.trim()) {
        speakWord(row.eng);
    }
};

window.applyTitleSuggestion = function(title) {
    document.getElementById('newSetTitleInput').value = title;
};

window.swapCreateSetColumns = function() {
    createSetRows.forEach(row => {
        const temp = row.eng;
        row.eng = row.vie;
        row.vie = temp;
    });
    renderCreateSetWordRows();
};

window.cleanEmptyCreateSetRows = function() {
    createSetRows = createSetRows.filter(r => r.eng.trim() !== '' || r.vie.trim() !== '');
    if (createSetRows.length === 0) {
        createSetRowIdCounter++;
        createSetRows.push({ id: createSetRowIdCounter, eng: '', pattern: '', type: '', vie: '' });
    }
    renderCreateSetWordRows();
};

window.clearAllCreateSetRows = function() {
    if (confirm("Bạn có chắc chắn muốn xóa tất cả các thẻ đang soạn thảo không?")) {
        createSetRows = [];
        for (let i = 0; i < 3; i++) {
            createSetRowIdCounter++;
            createSetRows.push({ id: createSetRowIdCounter, eng: '', pattern: '', type: '', vie: '' });
        }
        renderCreateSetWordRows();
    }
};

window.toggleDropdown = function(id) {
    const el = document.getElementById(id);
    if (el) {
        el.style.display = el.style.display === 'none' ? 'block' : 'none';
    }
};

// Close dropdown when clicking outside
document.addEventListener('click', (e) => {
    if (!e.target.closest('.dropdown-wrap')) {
        document.querySelectorAll('.dropdown-menu').forEach(menu => {
            menu.style.display = 'none';
        });
    }
});

window.insertWordTemplate = function(type) {
    const template = WORD_TEMPLATES[type];
    if (!template) return;

    if (template.setType === 'phrase' && createSetType !== 'phrase') {
        createSetType = 'phrase';
        updateCreateSetTypeUI();
    }

    const titleInput = document.getElementById('newSetTitleInput');
    if (!titleInput.value.trim()) {
        titleInput.value = template.title;
    }

    // Filter out completely empty trailing rows
    createSetRows = createSetRows.filter(r => r.eng.trim() !== '' || r.vie.trim() !== '');

    template.words.forEach(w => {
        createSetRowIdCounter++;
        createSetRows.push({
            id: createSetRowIdCounter,
            eng: w.eng,
            pattern: w.pattern || '',
            type: w.type || '',
            vie: w.vie
        });
    });

    renderCreateSetWordRows();
    document.getElementById('templateDropdown').style.display = 'none';
};

window.triggerCreateSetTxtUpload = function() {
    document.getElementById('createSetTxtFileInput').click();
};

window.handleCreateSetTxtFile = function(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        const text = e.target.result;
        const lines = text.split(/\r?\n/);
        let addedCount = 0;

        // Clean out empty rows first
        createSetRows = createSetRows.filter(r => r.eng.trim() !== '' || r.vie.trim() !== '');

        lines.forEach(line => {
            const parsed = parseDelimitedWordLine(line, '#', true);
            if (parsed) {
                createSetRowIdCounter++;
                createSetRows.push({
                    id: createSetRowIdCounter,
                    eng: parsed.eng,
                    pattern: parsed.pattern || '',
                    type: parsed.type || '',
                    vie: parsed.vie
                });
                addedCount++;
            }
        });

        const titleInput = document.getElementById('newSetTitleInput');
        if (!titleInput.value.trim()) {
            titleInput.value = file.name.replace(/\.[^/.]+$/, '').replace(/_/g, ' ');
        }

        renderCreateSetWordRows();
        alert(`Đã nhập thành công ${addedCount} từ vựng từ file .txt!`);
    };
    reader.readAsText(file);
    event.target.value = '';
};

window.openCreateSetBulkDrawer = function() {
    document.getElementById('createSetBulkDrawer').style.display = 'block';
    document.getElementById('createSetBulkInput').focus();
};

window.closeCreateSetBulkDrawer = function() {
    document.getElementById('createSetBulkDrawer').style.display = 'none';
};

window.applyCreateSetBulkPaste = function() {
    const raw = document.getElementById('createSetBulkInput').value.trim();
    if (!raw) return;

    createSetRows = createSetRows.filter(r => r.eng.trim() !== '' || r.vie.trim() !== '');

    const lines = raw.split(/\r?\n/);
    let count = 0;

    lines.forEach(line => {
        const parsed = parseDelimitedWordLine(line, '#', true);
        if (parsed) {
            createSetRowIdCounter++;
            createSetRows.push({
                id: createSetRowIdCounter,
                eng: parsed.eng,
                pattern: parsed.pattern || '',
                type: parsed.type || '',
                vie: parsed.vie
            });
            count++;
        }
    });

    document.getElementById('createSetBulkInput').value = '';
    closeCreateSetBulkDrawer();
    renderCreateSetWordRows();
    alert(`Đã thêm ${count} thẻ từ văn bản dán hàng loạt!`);
};

window.saveNewSet = function() {
    const titleInput = document.getElementById('newSetTitleInput');
    const title = titleInput.value.trim();

    if (!title) {
        alert("Vui lòng nhập tiêu đề cho học phần!");
        titleInput.focus();
        return;
    }

    const folder = document.getElementById('newSetFolderSelect').value || 'Chưa phân loại';
    const description = document.getElementById('newSetDescInput').value.trim();

    // Clean valid words: require at least eng or vie
    const cleanWords = [];
    createSetRows.forEach(r => {
        if ((r.eng || '').trim() || (r.vie || '').trim()) {
            cleanWords.push(buildWordObject(r.eng, r.pattern, r.type, r.vie, !!r.starred));
        }
    });

    if (cleanWords.length === 0) {
        const label = createSetType === 'phrase' ? 'bộ cụm từ' : 'học phần';
        if (!confirm(`${label.charAt(0).toUpperCase() + label.slice(1)} này hiện chưa có thẻ nào. Bạn có chắc muốn tạo trống không?`)) {
            return;
        }
    }

    if (editingSetIndex !== null && appData[editingSetIndex]) {
        // UPDATE EXISTING SET
        appData[editingSetIndex].title = title;
        appData[editingSetIndex].folder = folder;
        appData[editingSetIndex].description = description;
        appData[editingSetIndex].setType = createSetType;
        appData[editingSetIndex].words = cleanWords;
        saveAppData();
        openSet(editingSetIndex);
    } else {
        // CREATE NEW SET
        const newSet = {
            title,
            folder,
            description,
            setType: createSetType,
            words: cleanWords
        };
        appData.push(newSet);
        saveAppData();
        openSet(appData.length - 1);
    }
};

window.cancelCreateSet = function() {
    const hasContent = document.getElementById('newSetTitleInput').value.trim() !== '' ||
        createSetRows.some(r => r.eng.trim() !== '' || r.vie.trim() !== '');

    if (hasContent) {
        if (!confirm("Bạn có các thay đổi chưa lưu. Bạn có chắc chắn muốn hủy bỏ không?")) {
            return;
        }
    }

    navigateTo('library');
    if (currentOpenedFolder) {
        switchLibraryTab('folders');
    } else if (createSetType === 'phrase') {
        switchLibraryTab('phrases');
    }
};

window.deleteFolder = function(folderName) {
    if (folderName === 'Chưa phân loại') {
        alert('Không thể xóa thư mục mặc định "Chưa phân loại".');
        return;
    }

    if (confirm(`Bạn có chắc muốn xóa thư mục "${folderName}" không?\n\nLưu ý: Các học phần bên trong sẽ được chuyển về "Chưa phân loại" chứ KHÔNG bị xóa.`)) {
        const deletedFolderObj = folderData.find(f => f.name === folderName);
        const folderCopy = deletedFolderObj ? JSON.parse(JSON.stringify(deletedFolderObj)) : { name: folderName, color: '#3b82f6', icon: '📁' };

        const affectedSetIndices = [];
        appData.forEach((set, idx) => {
            if (set.folder === folderName) {
                affectedSetIndices.push(idx);
                set.folder = "Chưa phân loại";
            }
        });
        saveAppData();

        folderData = folderData.filter(f => f.name !== folderName);
        saveFolderData();

        pushUndoAction({
            type: 'DELETE_FOLDER',
            description: `Xóa thư mục "${folderName}"`,
            data: {
                folder: folderCopy,
                affectedSetIndices: affectedSetIndices
            }
        });

        if (currentOpenedFolder === folderName) {
            closeFolderContents();
        } else {
            renderLibrary();
        }
    }
};

// ==========================================
// FOLDER MANAGE MODAL (ADD SETS TO FOLDER)
// ==========================================
let targetFolderForModal = '';

window.openFolderManageModal = function(folderName) {
    targetFolderForModal = folderName;
    const meta = getFolderMeta(folderName);
    document.getElementById('folderManageTitle').innerHTML = `${meta.icon} Quản lý thư mục: ${escapeHtml(folderName)}`;
    document.getElementById('folderManageModal').style.display = 'flex';
    renderFolderSetsSelection();
};

window.closeFolderManageModal = function() {
    document.getElementById('folderManageModal').style.display = 'none';
    targetFolderForModal = '';
    renderLibrary();
};

function renderFolderSetsSelection() {
    const container = document.getElementById('folderSetsSelectionList');
    container.innerHTML = '';

    appData.forEach((set, index) => {
        const isInFolder = set.folder === targetFolderForModal;
        const item = document.createElement('div');
        item.className = 'material-item';
        item.innerHTML = `
            <div class="material-item-left">
                <div class="material-item-icon">📄</div>
                <div>
                    <div class="material-item-title">${escapeHtml(set.title)}</div>
                    <div class="material-item-desc">${set.words.length} từ • Hiện tại: ${escapeHtml(set.folder || 'Chưa phân loại')}</div>
                </div>
            </div>
            <button class="btn-circle-toggle ${isInFolder ? 'active' : ''}" onclick="toggleSetFolderMembership(${index})">
                ${isInFolder ? '✓' : '+'}
            </button>
        `;
        container.appendChild(item);
    });
}

window.toggleSetFolderMembership = function(index) {
    if (appData[index].folder === targetFolderForModal) {
        appData[index].folder = 'Chưa phân loại';
    } else {
        appData[index].folder = targetFolderForModal;
    }
    saveAppData();
    renderFolderSetsSelection();
};

// ==========================================================================
// 4. SET DETAIL VIEW (PRACTICE, MANAGEMENT, WORD LIST)
// ==========================================================================

window.openSet = function(index) {
    currentSetIndex = index;
    currentSetTab = 'study';
    navigateTo('detail');
    switchSetTab('study');
    saveNavState();
};

window.openPhraseAISet = function(index) {
    currentSetIndex = index;
    currentSetTab = 'phraseAI';
    navigateTo('detail');
    switchSetTab('phraseAI');
    saveNavState();
};

window.goBackFromSetDetail = function() {
    if (typeof clearRowSelection === 'function') clearRowSelection(false);
    const set = getCurrentSet();
    const wasPhrase = isPhraseSet(set);
    navigateTo('library');
    if (currentOpenedFolder) {
        switchLibraryTab('folders');
    } else if (wasPhrase) {
        switchLibraryTab('phrases');
    } else {
        switchLibraryTab('sets');
    }
    saveNavState();
};

function renderSetDetail() {
    const set = getCurrentSet();
    if (!set) {
        navigateTo('library');
        return;
    }

    const isHub = isVirtualHubIndex(currentSetIndex);
    const isPhrase = isPhraseSet(set);

    const phraseTabBtn = document.getElementById('setTabPhraseAI');
    if (phraseTabBtn) {
        // Strictly hide Phrase/AI tab on regular Vocabulary sets ("còn từ vựng thì vẫn như trước đó")
        phraseTabBtn.style.display = isPhrase ? 'inline-flex' : 'none';
    }

    const manageTabBtn = document.getElementById('setTabManage');
    if (manageTabBtn) {
        manageTabBtn.style.display = isHub ? 'none' : 'inline-flex';
        manageTabBtn.innerHTML = isPhrase ? '➕ Thêm &amp; Quản lý cụm' : '➕ Thêm &amp; Quản lý từ';
    }

    const listTabLabel = document.getElementById('setListTabLabel');
    if (listTabLabel) {
        listTabLabel.textContent = isPhrase ? '📋 Danh sách cụm' : '📋 Danh sách từ';
    }

    // Never allow Vocab set to stay stuck on phraseAI tab
    if (!isPhrase && currentSetTab === 'phraseAI') {
        currentSetTab = 'study';
        const studyBtn = document.getElementById('setTabStudy');
        const studySec = document.getElementById('setStudySection');
        const phraseSec = document.getElementById('setPhraseAISection');
        if (studyBtn) studyBtn.classList.add('active');
        if (phraseTabBtn) phraseTabBtn.classList.remove('active');
        if (studySec) studySec.style.display = 'block';
        if (phraseSec) phraseSec.style.display = 'none';
    }

    const fMeta = getFolderMeta(set.folder);
    document.getElementById('detailSetTitle').textContent = set.title;
    const detailFolderEl = document.getElementById('detailSetFolder');
    detailFolderEl.textContent = `${fMeta.icon} ${set.folder || 'Chưa phân loại'}`;
    detailFolderEl.style.color = isHub ? '#f59e0b' : fMeta.color;
    document.getElementById('detailWordCount').textContent = isHub
        ? `${set.words.length} ${isPhrase ? 'cụm cần ôn' : 'từ cần ôn'}`
        : `${set.words.length} ${isPhrase ? 'cụm từ' : 'thuật ngữ'}`;
    document.getElementById('setListWordCount').textContent = set.words.length;

    if (currentSetTab === 'study') {
        renderStudyTable();
    } else if (currentSetTab === 'phraseAI') {
        if (typeof renderPhraseAISection === 'function') {
            renderPhraseAISection();
        }
    } else if (currentSetTab === 'manage') {
        if (isHub) {
            switchSetTab('study');
        } else {
            updateBulkPreview();
        }
    } else if (currentSetTab === 'list') {
        renderWordListTable();
    }
}

window.switchSetTab = function(tabName) {
    if (typeof clearRowSelection === 'function') clearRowSelection(false);
    const set = getCurrentSet();
    const isPhrase = isPhraseSet(set);
    if (tabName === 'phraseAI' && !isPhrase) {
        tabName = 'study';
    }

    currentSetTab = tabName;
    document.getElementById('setTabStudy').classList.toggle('active', tabName === 'study');
    const phraseTabBtn = document.getElementById('setTabPhraseAI');
    if (phraseTabBtn) phraseTabBtn.classList.toggle('active', tabName === 'phraseAI');
    document.getElementById('setTabManage').classList.toggle('active', tabName === 'manage');
    document.getElementById('setTabList').classList.toggle('active', tabName === 'list');

    document.getElementById('setStudySection').style.display = tabName === 'study' ? 'block' : 'none';
    const phraseSection = document.getElementById('setPhraseAISection');
    if (phraseSection) phraseSection.style.display = tabName === 'phraseAI' ? 'block' : 'none';
    document.getElementById('setManageSection').style.display = tabName === 'manage' ? 'block' : 'none';
    document.getElementById('setListSection').style.display = tabName === 'list' ? 'block' : 'none';

    renderSetDetail();
    saveNavState();
};

// --- STUDY ANSWERS & RESULTS PERSISTENCE (LOCALSTORAGE) ---
function getStudyStorageKey(index) {
    if (index === 'starred_hub') return 'toeic_study_answers_starred_hub';
    if (index === 'starred_phrase_hub') return 'toeic_study_answers_starred_phrase_hub';
    const set = appData[index];
    if (set && set.title) {
        const safeTitle = (set.title || '').replace(/[^a-zA-Z0-9_\u00C0-\u024F\u1E00-\u1EFF]/g, '_').slice(0, 40);
        return `toeic_study_answers_${index}_${safeTitle}`;
    }
    return `studyAnswers_${index}`;
}

function getStudyResultsKey(index) {
    if (index === 'starred_hub') return 'toeic_study_results_starred_hub';
    if (index === 'starred_phrase_hub') return 'toeic_study_results_starred_phrase_hub';
    const set = appData[index];
    if (set && set.title) {
        const safeTitle = (set.title || '').replace(/[^a-zA-Z0-9_\u00C0-\u024F\u1E00-\u1EFF]/g, '_').slice(0, 40);
        return `toeic_study_results_${index}_${safeTitle}`;
    }
    return `studyResults_${index}`;
}

function loadStudyAnswers(index) {
    const primaryKey = getStudyStorageKey(index);
    const legacyKey = `studyAnswers_${index}`;
    
    let raw = localStorage.getItem(primaryKey);
    if (!raw) {
        raw = localStorage.getItem(legacyKey);
    }
    // Backward compatibility: import legacy answers from sessionStorage if found
    if (!raw) {
        try {
            raw = sessionStorage.getItem(legacyKey);
            if (raw) {
                localStorage.setItem(primaryKey, raw);
                localStorage.setItem(legacyKey, raw);
            }
        } catch (e) {}
    }
    
    if (raw) {
        try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) return parsed;
        } catch (e) {
            console.warn('Failed to parse saved study answers:', e);
        }
    }
    return [];
}

function saveStudyAnswers(index, answersArray, triggerSync = true) {
    const primaryKey = getStudyStorageKey(index);
    const legacyKey = `studyAnswers_${index}`;
    const serialized = JSON.stringify(answersArray);
    try {
        localStorage.setItem(primaryKey, serialized);
        localStorage.setItem(legacyKey, serialized);
        sessionStorage.setItem(legacyKey, serialized);
        localStorage.setItem(`toeic_study_time_${index}`, Date.now().toString());
    } catch (e) {
        console.warn('Failed to save study answers:', e);
    }
    if (triggerSync && typeof triggerCloudSync === 'function') {
        triggerCloudSync();
    }
}

function loadStudyResults(index) {
    const primaryKey = getStudyResultsKey(index);
    const legacyKey = `studyResults_${index}`;
    let raw = localStorage.getItem(primaryKey);
    if (!raw) raw = localStorage.getItem(legacyKey);
    if (raw) {
        try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) return parsed;
        } catch (e) {
            console.warn('Failed to parse saved study results:', e);
        }
    }
    return [];
}

function saveStudyResults(index, resultsArray, triggerSync = true) {
    const primaryKey = getStudyResultsKey(index);
    const legacyKey = `studyResults_${index}`;
    const serialized = JSON.stringify(resultsArray);
    try {
        localStorage.setItem(primaryKey, serialized);
        localStorage.setItem(legacyKey, serialized);
        localStorage.setItem(`toeic_study_time_${index}`, Date.now().toString());
    } catch (e) {
        console.warn('Failed to save study results:', e);
    }
    if (triggerSync && typeof triggerCloudSync === 'function') {
        triggerCloudSync();
    }
}

function clearStudyAnswersForSet(index, triggerSync = true) {
    const primaryAnsKey = getStudyStorageKey(index);
    const legacyAnsKey = `studyAnswers_${index}`;
    const primaryResKey = getStudyResultsKey(index);
    const legacyResKey = `studyResults_${index}`;
    try {
        localStorage.removeItem(primaryAnsKey);
        localStorage.removeItem(legacyAnsKey);
        localStorage.removeItem(primaryResKey);
        localStorage.removeItem(legacyResKey);
        sessionStorage.removeItem(legacyAnsKey);
        localStorage.setItem(`toeic_study_time_${index}`, Date.now().toString());
    } catch (e) {}
    if (triggerSync && typeof triggerCloudSync === 'function') {
        triggerCloudSync();
    }
}

// --- STARRED FILTER & STUDY CONTROLS ---
window.setStudyFilter = function(filterType) {
    if (typeof clearRowSelection === 'function') clearRowSelection(false);
    currentStudyFilter = filterType;
    const btnAll = document.getElementById('filterAllWordsBtn');
    const btnStarred = document.getElementById('filterStarredWordsBtn');
    if (btnAll && btnStarred) {
        btnAll.classList.toggle('active', filterType === 'all');
        btnStarred.classList.toggle('active', filterType === 'starred');
    }
    renderStudyTable();
};

function updateStudyFilterCounts() {
    const set = getCurrentSet();
    const totalWords = set ? set.words.length : 0;
    const starredWords = set ? set.words.filter(w => w.starred).length : 0;

    const chipAll = document.getElementById('chipCountAll');
    const chipStarred = document.getElementById('chipCountStarred');
    if (chipAll) chipAll.textContent = totalWords;
    if (chipStarred) chipStarred.textContent = starredWords;
}

window.toggleStarWord = function(index, event, skipPushUndo = false) {
    if (event) event.stopPropagation();
    const set = getCurrentSet();
    if (!set || !set.words[index]) return;

    const word = set.words[index];
    const prevStarred = !!word.starred;
    const newStarred = !prevStarred;
    word.starred = newStarred;

    const wordEng = word.eng || 'thuật ngữ';

    // If inside virtual starred hub, update the source set word
    if (set.isVirtualStarredSet && typeof word._originalSetIndex === 'number') {
        const origSet = appData[word._originalSetIndex];
        if (origSet && origSet.words[word._originalWordIndex]) {
            origSet.words[word._originalWordIndex].starred = word.starred;
        }
    }

    saveAppData(); // Persists to localStorage and triggers Firebase Cloud Sync

    if (!skipPushUndo) {
        pushUndoAction({
            type: 'TOGGLE_STAR',
            description: newStarred ? `Đánh dấu sao ⭐ "${escapeHtml(wordEng)}"` : `Bỏ đánh dấu sao "${escapeHtml(wordEng)}"`,
            data: {
                setIndex: currentSetIndex,
                wordIndex: index,
                prevStarred: prevStarred,
                newStarred: newStarred,
                isVirtual: !!set.isVirtualStarredSet,
                originalSetIndex: word._originalSetIndex,
                originalWordIndex: word._originalWordIndex
            }
        });
    }

    // Update row in DOM
    const tr = document.querySelector(`tr[data-word-index="${index}"]`);
    if (tr) {
        tr.classList.toggle('row-starred', word.starred);
        const btn = tr.querySelector('.star-btn');
        if (btn) {
            btn.classList.toggle('active', word.starred);
            btn.innerHTML = word.starred ? '⭐' : '☆';
            btn.title = word.starred ? 'Bỏ đánh dấu (Alt+S)' : 'Đánh dấu cần ôn (Alt+S)';
        }
    }

    updateStudyFilterCounts();

    // If in 'starred' filter mode and word is unstarred, refresh after brief animation
    if (currentStudyFilter === 'starred' && !word.starred && tr) {
        tr.style.opacity = '0.35';
        tr.style.transition = 'opacity 0.25s ease';
        setTimeout(() => {
            renderStudyTable();
        }, 280);
    }
};

// --- ROW SELECTION & MULTI-ROW RESULT CLEARING STATE ---
let selectedStudyIndices = new Set();
let lastSelectedDisplayIndex = null;
let isRowDragSelecting = false;
let dragStartIndex = null;
let wasRowDragged = false;

function updateStudyTableHeaders() {
    const set = getCurrentSet();
    const promptHeader = document.getElementById('studyColPromptHeader');
    const answerHeader = document.getElementById('studyColAnswerHeader');
    if (!promptHeader || !answerHeader || !set || !set.words || set.words.length === 0) return;

    const viRegex = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
    let viPromptCount = 0;
    let enPromptCount = 0;

    set.words.forEach(w => {
        if (viRegex.test(w.eng)) viPromptCount++;
        else enPromptCount++;
    });

    if (viPromptCount > enPromptCount && viPromptCount > 0) {
        promptHeader.textContent = 'Nghĩa tiếng Việt';
        promptHeader.title = 'Từ hỏi (Tiếng Việt)';
        answerHeader.innerHTML = 'Từ vựng tiếng Anh <span style="font-size: 11px; font-weight: normal; opacity: 0.75;">(Gõ đáp án)</span>';
    } else if (enPromptCount > viPromptCount && enPromptCount > 0) {
        promptHeader.textContent = 'Từ / Cụm từ (English)';
        promptHeader.title = 'Từ / Cụm từ (English)';
        answerHeader.innerHTML = 'Nghĩa tiếng Việt <span style="font-size: 11px; font-weight: normal; opacity: 0.75;">(Gõ đáp án)</span>';
    } else {
        promptHeader.textContent = 'Thuật ngữ / Câu hỏi';
        promptHeader.title = 'Thuật ngữ / Câu hỏi';
        answerHeader.innerHTML = 'Đáp án cần gõ';
    }
}

function updateWordListTableHeaders() {
    const set = getCurrentSet();
    const promptHeader = document.getElementById('wordListColPromptHeader');
    const answerHeader = document.getElementById('wordListColAnswerHeader');
    if (!promptHeader || !answerHeader || !set || !set.words || set.words.length === 0) return;

    const viRegex = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
    let viPromptCount = 0;
    let enPromptCount = 0;

    set.words.forEach(w => {
        if (viRegex.test(w.eng)) viPromptCount++;
        else enPromptCount++;
    });

    if (viPromptCount > enPromptCount && viPromptCount > 0) {
        promptHeader.textContent = 'Tiếng Việt';
        answerHeader.textContent = 'Tiếng Anh';
    } else {
        promptHeader.textContent = 'Tiếng Anh';
        answerHeader.textContent = 'Tiếng Việt';
    }
}

// --- STUDY TAB (TABLE TYPING PRACTICE) ---
function renderStudyTable() {
    const set = getCurrentSet();
    const tbody = document.getElementById('vocabBody');
    tbody.innerHTML = '';

    updateStudyFilterCounts();
    updateStudyTableHeaders();

    if (!set || set.words.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; padding: 40px; color: var(--text-muted);">
            Chưa có từ vựng nào trong phần này.
        </td></tr>`;
        updateStudyStats();
        updateRowSelectionUI();
        return;
    }

    let wordsToRender = set.words.map((item, originalIndex) => ({ item, originalIndex }));
    if (currentStudyFilter === 'starred') {
        wordsToRender = wordsToRender.filter(({ item }) => item.starred);
    }

    if (wordsToRender.length === 0 && currentStudyFilter === 'starred') {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; padding: 50px 20px; color: var(--text-muted);">
            <div style="font-size: 36px; margin-bottom: 10px;">⭐</div>
            <strong style="font-size: 15px; color: var(--text-main);">Chưa có từ nào được đánh dấu cần ôn!</strong>
            <p style="margin-top: 6px; font-size: 13px;">Bấm vào biểu tượng ngôi sao <strong>☆</strong> hoặc phím tắt <strong>Alt + S</strong> ở bất kỳ dòng nào để đánh dấu các từ bạn cần tập trung ôn luyện.</p>
            <button class="btn btn-outline btn-sm" style="margin-top: 14px;" onclick="setStudyFilter('all')">Xem tất cả từ</button>
        </td></tr>`;
        updateStudyStats();
        updateRowSelectionUI();
        return;
    }

    // Clean up any stale selected indices out of bounds
    for (const idx of selectedStudyIndices) {
        if (idx >= set.words.length) {
            selectedStudyIndices.delete(idx);
        }
    }

    const savedAnswers = loadStudyAnswers(currentSetIndex);
    const savedResults = loadStudyResults(currentSetIndex);
    const viRegex = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

    wordsToRender.forEach(({ item, originalIndex }, displayIndex) => {
        const oldAns = savedAnswers[originalIndex] || '';
        const oldRes = savedResults[originalIndex] || null;
        const isStarred = !!item.starred;
        const isSelected = selectedStudyIndices.has(originalIndex);

        const isAnswerEnglish = !viRegex.test(item.vie) && viRegex.test(item.eng);
        const inputPlaceholder = isAnswerEnglish
            ? 'Gõ tiếng Anh rồi Enter...'
            : 'Gõ đáp án rồi Enter...';

        let inputClass = 'answer-input';
        let resultHtml = '';

        if (oldRes === 'correct') {
            inputClass += ' input-correct';
            resultHtml = `
                <div class="result-cell-content">
                    <span class="result-correct">✅ Đúng</span>
                    <button class="btn-clear-single-res" onclick="clearSingleRowResult(${originalIndex}, event)" title="Xóa kết quả dòng này">✕</button>
                </div>`;
        } else if (oldRes === 'wrong') {
            inputClass += ' input-wrong';
            const expectedHtml = `${escapeHtml(item.vie)}${isAnswerEnglish ? renderPatternBadgeHtml(item.pattern) : ''}`;
            resultHtml = `
                <div class="result-cell-content">
                    <span class="result-wrong">❌ Sai</span> <span class="result-expected">(${expectedHtml})</span>
                    <button class="btn-clear-single-res" onclick="clearSingleRowResult(${originalIndex}, event)" title="Xóa kết quả dòng này">✕</button>
                </div>`;
        } else if (oldRes === 'revealed') {
            inputClass += ' input-revealed';
            const expectedHtml = `${escapeHtml(item.vie)}${isAnswerEnglish ? renderPatternBadgeHtml(item.pattern) : ''}`;
            resultHtml = `
                <div class="result-cell-content">
                    <span class="result-revealed">💡 Đáp án:</span> <span class="result-expected">(${expectedHtml})</span>
                    <button class="btn-clear-single-res" onclick="clearSingleRowResult(${originalIndex}, event)" title="Xóa kết quả dòng này">✕</button>
                </div>`;
        } else {
            resultHtml = `<button class="btn-show-hint" onclick="revealStudyAnswer(${originalIndex})" title="Xem đáp án (Ctrl+Enter hoặc F2)">💡 Đáp án</button>`;
        }

        const tr = document.createElement('tr');
        if (isStarred) {
            tr.classList.add('row-starred');
        }
        if (isSelected) {
            tr.classList.add('row-selected');
        }
        tr.setAttribute('data-word-index', originalIndex);
        tr.setAttribute('data-display-index', displayIndex);

        // Click or drag anywhere on the row to select / drag-select
        tr.addEventListener('mousedown', (e) => handleStudyRowMouseDown(displayIndex, originalIndex, e));
        tr.addEventListener('mouseenter', (e) => handleStudyRowMouseEnter(displayIndex, originalIndex, e));
        tr.addEventListener('click', (e) => handleStudyRowClick(displayIndex, originalIndex, e));

        tr.innerHTML = `
            <td class="star-cell" style="text-align: center;">
                <button class="star-btn ${isStarred ? 'active' : ''}" onclick="toggleStarWord(${originalIndex}, event)" title="${isStarred ? 'Bỏ đánh dấu (Alt+S)' : 'Đánh dấu cần ôn (Alt+S)'}">
                    ${isStarred ? '⭐' : '☆'}
                </button>
            </td>
            <td class="stt-cell" data-display-index="${displayIndex}" data-word-index="${originalIndex}">
                <span class="stt-num">${displayIndex + 1}</span>
                <span class="stt-check-indicator">✓</span>
            </td>
            <td>
                <div class="word-prompt">
                    <span>${escapeHtml(item.eng)}</span>
                    <button class="speak-icon-btn" onclick="speakWord('${escapeJsString(item.eng)}')" title="Nghe phát âm (hoặc bấm Tab)">🔊</button>
                </div>
            </td>
            <td>${renderPatternColumnCellHtml(item.pattern)}</td>
            <td><span class="type-badge">${escapeHtml(item.type || '-')}</span></td>
            <td>
                <input type="text" class="${inputClass}" placeholder="${inputPlaceholder}" value="${escapeHtml(oldAns)}" data-index="${originalIndex}">
            </td>
            <td class="result-cell" data-result-for="${originalIndex}">
                ${resultHtml}
            </td>
        `;
        tbody.appendChild(tr);
    });

    setupStudyEvents();
    updateStudyStats();
    updateRowSelectionUI();
}

function checkStudyScore(input, index) {
    const set = getCurrentSet();
    if (!set || !set.words[index]) return;

    const userAnswer = input.value.trim().toLowerCase();
    const correctAnswer = (set.words[index]?.vie || '').trim().toLowerCase();
    const resultCell = document.querySelector(`.result-cell[data-result-for="${index}"]`);

    const savedAnswers = loadStudyAnswers(currentSetIndex);
    const savedResults = loadStudyResults(currentSetIndex);

    savedAnswers[index] = input.value;

    if (userAnswer === '') {
        savedResults[index] = null;
        if (resultCell) {
            resultCell.innerHTML = `<button class="btn-show-hint" onclick="revealStudyAnswer(${index})" title="Xem đáp án (Ctrl+Enter hoặc F2)">💡 Đáp án</button>`;
        }
        input.classList.remove('input-correct', 'input-wrong', 'input-revealed');
    } else if (isAnswerFuzzyMatch(userAnswer, correctAnswer)) {
        savedResults[index] = 'correct';
        if (resultCell) {
            resultCell.innerHTML = `
                <div class="result-cell-content">
                    <span class="result-correct">✅ Đúng</span>
                    <button class="btn-clear-single-res" onclick="clearSingleRowResult(${index}, event)" title="Xóa kết quả dòng này">✕</button>
                </div>`;
        }
        input.classList.add('input-correct');
        input.classList.remove('input-wrong', 'input-revealed');
    } else {
        savedResults[index] = 'wrong';
        if (resultCell) {
            const w = set.words[index];
            const viRegex = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
            const isEngAns = !viRegex.test(w.vie) && viRegex.test(w.eng);
            const expectedHtml = `${escapeHtml(w.vie)}${isEngAns ? renderPatternBadgeHtml(w.pattern) : ''}`;
            resultCell.innerHTML = `
                <div class="result-cell-content">
                    <span class="result-wrong">❌ Sai</span> <span class="result-expected">(${expectedHtml})</span>
                    <button class="btn-clear-single-res" onclick="clearSingleRowResult(${index}, event)" title="Xóa kết quả dòng này">✕</button>
                </div>`;
        }
        input.classList.add('input-wrong');
        input.classList.remove('input-correct', 'input-revealed');
    }

    saveStudyAnswers(currentSetIndex, savedAnswers);
    saveStudyResults(currentSetIndex, savedResults);
    updateStudyStats();
}

window.revealStudyAnswer = function(index) {
    const set = getCurrentSet();
    if (!set || !set.words[index]) return;

    const input = document.querySelector(`#vocabTable .answer-input[data-index="${index}"]`);
    const resultCell = document.querySelector(`.result-cell[data-result-for="${index}"]`);

    const savedAnswers = loadStudyAnswers(currentSetIndex);
    const savedResults = loadStudyResults(currentSetIndex);

    savedResults[index] = 'revealed';
    saveStudyResults(currentSetIndex, savedResults);

    if (resultCell) {
        const w = set.words[index];
        const viRegex = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
        const isEngAns = !viRegex.test(w.vie) && viRegex.test(w.eng);
        const expectedHtml = `${escapeHtml(w.vie)}${isEngAns ? renderPatternBadgeHtml(w.pattern) : ''}`;
        resultCell.innerHTML = `
            <div class="result-cell-content">
                <span class="result-revealed">💡 Đáp án:</span> <span class="result-expected">(${expectedHtml})</span>
                <button class="btn-clear-single-res" onclick="clearSingleRowResult(${index}, event)" title="Xóa kết quả dòng này">✕</button>
            </div>`;
    }

    if (input) {
        input.classList.add('input-revealed');
        input.classList.remove('input-correct', 'input-wrong');
        input.focus();
    }

    updateStudyStats();
};

function setupStudyEvents() {
    const inputs = document.querySelectorAll('#vocabTable .answer-input');
    const set = getCurrentSet();
    if (!set) return;

    inputs.forEach((input, seqIndex) => {
        const wordIndex = parseInt(input.getAttribute('data-index'), 10);

        input.addEventListener('focus', () => {
            if (selectedStudyIndices.size > 0) {
                clearRowSelection(false);
            }
            if (isAutoSpeakEnabled && set.words[wordIndex]) {
                speakWord(set.words[wordIndex].eng);
            }
        });

        // Real-time autosave text ONLY
        input.addEventListener('input', () => {
            const savedAnswers = loadStudyAnswers(currentSetIndex);
            const savedResults = loadStudyResults(currentSetIndex);

            savedAnswers[wordIndex] = input.value;
            savedResults[wordIndex] = null;

            saveStudyAnswers(currentSetIndex, savedAnswers);
            saveStudyResults(currentSetIndex, savedResults);

            const resultCell = document.querySelector(`.result-cell[data-result-for="${wordIndex}"]`);
            if (resultCell) {
                resultCell.innerHTML = `<button class="btn-show-hint" onclick="revealStudyAnswer(${wordIndex})" title="Xem đáp án (Ctrl+Enter hoặc F2)">💡 Đáp án</button>`;
            }
            input.classList.remove('input-correct', 'input-wrong', 'input-revealed');

            updateStudyStats();
        });

        input.addEventListener('keydown', (e) => {
            // A. Shortcut to toggle Star: Alt + S
            if (e.altKey && (e.key === 's' || e.key === 'S')) {
                e.preventDefault();
                toggleStarWord(wordIndex);
                return;
            }

            // A2. Shortcut to swap current word direction: Alt + X
            if (e.altKey && (e.key === 'x' || e.key === 'X')) {
                e.preventDefault();
                swapStudyWordsForIndices([wordIndex]);
                return;
            }

            // B. Shortcut to clear current row: Alt + Delete or Ctrl + Delete
            if ((e.altKey || e.ctrlKey) && (e.key === 'Delete' || e.key === 'Backspace')) {
                e.preventDefault();
                clearSingleRowResult(wordIndex);
                return;
            }

            // C. Shortcut to reveal answer: F2, Ctrl+Enter, Alt+Enter, or Alt+H
            if (e.key === 'F2' || ((e.ctrlKey || e.altKey) && e.key === 'Enter') || (e.altKey && (e.key === 'h' || e.key === 'H'))) {
                e.preventDefault();
                revealStudyAnswer(wordIndex);
                return;
            }

            // D. Tab: Pronounce English word
            if (e.key === 'Tab') {
                e.preventDefault();
                if (set.words[wordIndex]) {
                    const w = set.words[wordIndex];
                    const viRegex = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
                    const enText = !viRegex.test(w.eng) ? w.eng : (!viRegex.test(w.vie) ? w.vie : w.eng);
                    speakWord(enText, 'en-US');
                }
                return;
            }

            // E. Enter: Submit answer & validate ONLY when Enter is pressed
            if (e.key === 'Enter') {
                e.preventDefault();
                checkStudyScore(input, wordIndex);

                if (seqIndex + 1 < inputs.length) {
                    inputs[seqIndex + 1].focus();
                }
                return;
            }

            // F. Arrow Up / Down navigation
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (seqIndex + 1 < inputs.length) inputs[seqIndex + 1].focus();
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (seqIndex - 1 >= 0) inputs[seqIndex - 1].focus();
            }
        });
    });
}

function updateStudyStats() {
    const visibleRows = document.querySelectorAll('#vocabBody tr[data-word-index]');
    const total = visibleRows.length;
    let correct = 0;
    let wrong = 0;

    visibleRows.forEach(row => {
        const cell = row.querySelector('.result-cell');
        if (cell) {
            if (cell.querySelector('.result-correct')) {
                correct++;
            } else if (cell.querySelector('.result-wrong') || cell.querySelector('.result-revealed')) {
                wrong++;
            }
        }
    });

    const answered = correct + wrong;
    const remaining = Math.max(0, total - answered);

    document.getElementById('statTotal').textContent = total;
    document.getElementById('statCorrect').textContent = correct;
    document.getElementById('statWrong').textContent = wrong;
    document.getElementById('statPercent').textContent = answered > 0 ? Math.round((correct / answered) * 100) + '%' : '0%';

    const remainingEl = document.getElementById('statRemaining');
    if (remainingEl) remainingEl.textContent = remaining;

    const progCorrect = document.getElementById('studyProgressCorrect');
    const progWrong = document.getElementById('studyProgressWrong');
    if (progCorrect && progWrong) {
        const correctPct = total > 0 ? (correct / total) * 100 : 0;
        const wrongPct = total > 0 ? (wrong / total) * 100 : 0;
        progCorrect.style.width = `${correctPct}%`;
        progWrong.style.width = `${wrongPct}%`;
    }
}

window.scrollToNextUnanswered = function() {
    const inputs = document.querySelectorAll('#vocabTable .answer-input');
    const results = loadStudyResults(currentSetIndex);

    for (let i = 0; i < inputs.length; i++) {
        const wordIdx = parseInt(inputs[i].getAttribute('data-index'), 10);
        if (!results[wordIdx] || inputs[i].value.trim() === '') {
            inputs[i].scrollIntoView({ behavior: 'smooth', block: 'center' });
            inputs[i].focus();
            return;
        }
    }

    if (inputs.length > 0) {
        inputs[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
        inputs[0].focus();
    }
};

// --- ROW SELECTION & GOOGLE SHEETS-LIKE RESULT CLEARING IMPLEMENTATION ---

window.handleStudyRowClick = function(displayIndex, originalIndex, event) {
    // If clicked on an interactive control (input or button), let that control handle its action
    if (event.target.closest('button, input, a, select')) return;

    // If mouse was dragged across rows, dragging already set the selection
    if (wasRowDragged) {
        wasRowDragged = false;
        return;
    }

    if (event.shiftKey && lastSelectedDisplayIndex !== null) {
        // Range selection between lastSelectedDisplayIndex and displayIndex
        const visibleRows = Array.from(document.querySelectorAll('#vocabBody tr[data-word-index]'));
        const minIdx = Math.min(lastSelectedDisplayIndex, displayIndex);
        const maxIdx = Math.max(lastSelectedDisplayIndex, displayIndex);

        visibleRows.forEach(row => {
            const dIdx = parseInt(row.getAttribute('data-display-index'), 10);
            const wIdx = parseInt(row.getAttribute('data-word-index'), 10);
            if (dIdx >= minIdx && dIdx <= maxIdx) {
                selectedStudyIndices.add(wIdx);
            }
        });
    } else if (event.ctrlKey || event.metaKey) {
        // Toggle single row
        if (selectedStudyIndices.has(originalIndex)) {
            selectedStudyIndices.delete(originalIndex);
        } else {
            selectedStudyIndices.add(originalIndex);
        }
        lastSelectedDisplayIndex = displayIndex;
    } else {
        // Single row click without modifier:
        // If clicking on an already selected row, deselect it (support "bấm bất cứ đâu để hủy chọn")
        if (selectedStudyIndices.has(originalIndex)) {
            clearRowSelection();
            return;
        } else {
            // Select this row
            selectedStudyIndices.clear();
            selectedStudyIndices.add(originalIndex);
            lastSelectedDisplayIndex = displayIndex;
        }
    }
    updateRowSelectionUI();
};

window.handleStudyRowMouseDown = function(displayIndex, originalIndex, event) {
    if (event.button !== 0) return; // Only left mouse button
    // Ignore clicks on buttons, inputs, links
    if (event.target.closest('button, input, a, select')) return;
    if (event.shiftKey || event.ctrlKey || event.metaKey) return;

    isRowDragSelecting = true;
    dragStartIndex = displayIndex;
    wasRowDragged = false;
};

window.handleStudyRowMouseEnter = function(displayIndex, originalIndex, event) {
    if (!isRowDragSelecting || dragStartIndex === null) return;
    if (displayIndex !== dragStartIndex) {
        wasRowDragged = true;
    }

    const sel = window.getSelection();
    if (sel) sel.removeAllRanges();

    const visibleRows = Array.from(document.querySelectorAll('#vocabBody tr[data-word-index]'));
    const minIdx = Math.min(dragStartIndex, displayIndex);
    const maxIdx = Math.max(dragStartIndex, displayIndex);

    selectedStudyIndices.clear();
    visibleRows.forEach(row => {
        const dIdx = parseInt(row.getAttribute('data-display-index'), 10);
        const wIdx = parseInt(row.getAttribute('data-word-index'), 10);
        if (dIdx >= minIdx && dIdx <= maxIdx) {
            selectedStudyIndices.add(wIdx);
        }
    });
    lastSelectedDisplayIndex = displayIndex;
    updateRowSelectionUI();
};

document.addEventListener('mouseup', () => {
    if (isRowDragSelecting) {
        isRowDragSelecting = false;
        dragStartIndex = null;
        setTimeout(() => { wasRowDragged = false; }, 50);
    }
});

// Click anywhere to deselect ("có thể bấm bất cứ đâu để hủy chọn")
document.addEventListener('mousedown', (e) => {
    if (selectedStudyIndices.size === 0) return;

    // Do NOT deselect if clicking inside the floating selection bar (e.g. clicking "Xóa kết quả" or "Bỏ chọn")
    if (e.target.closest('#studySelectionBar')) return;

    // Do NOT deselect if clicking the STT header
    if (e.target.closest('.stt-header')) return;

    // If clicking an input field: deselect immediately so user can type freely
    if (e.target.closest('input')) {
        clearRowSelection();
        return;
    }

    // If clicking a button in a row (e.g. star, speak, hint, delete single): deselect rows
    if (e.target.closest('button')) {
        clearRowSelection();
        return;
    }

    // If clicking inside a row (not on input or button), handleStudyRowMouseDown & handleStudyRowClick will handle it
    const row = e.target.closest('#vocabBody tr[data-word-index]');
    if (row) return;

    // Clicked anywhere outside the rows: deselect all!
    clearRowSelection();
});

window.toggleSelectAllStudyRows = function() {
    const visibleRows = Array.from(document.querySelectorAll('#vocabBody tr[data-word-index]'));
    if (visibleRows.length === 0) return;

    const allSelected = visibleRows.every(row => {
        const wIdx = parseInt(row.getAttribute('data-word-index'), 10);
        return selectedStudyIndices.has(wIdx);
    });

    if (allSelected) {
        selectedStudyIndices.clear();
        lastSelectedDisplayIndex = null;
    } else {
        visibleRows.forEach(row => {
            const wIdx = parseInt(row.getAttribute('data-word-index'), 10);
            selectedStudyIndices.add(wIdx);
        });
    }
    updateRowSelectionUI();
};

window.updateRowSelectionUI = function() {
    const visibleRows = document.querySelectorAll('#vocabBody tr[data-word-index]');
    let count = 0;

    visibleRows.forEach(row => {
        const wIdx = parseInt(row.getAttribute('data-word-index'), 10);
        const isSelected = selectedStudyIndices.has(wIdx);
        row.classList.toggle('row-selected', isSelected);
        if (isSelected) count++;
    });

    const bar = document.getElementById('studySelectionBar');
    const countText = document.getElementById('studySelectedCountText');
    const sttHeader = document.querySelector('.stt-header');

    if (bar && countText) {
        if (count > 0) {
            bar.style.display = 'flex';
            countText.textContent = `Đã chọn ${count} hàng`;
        } else {
            bar.style.display = 'none';
        }
    }

    if (sttHeader) {
        const totalVisible = visibleRows.length;
        if (totalVisible > 0 && count === totalVisible) {
            sttHeader.title = "Bấm để bỏ chọn tất cả các dòng";
            sttHeader.classList.add('all-selected');
        } else {
            sttHeader.title = "Bấm để chọn tất cả hoặc bỏ chọn tất cả các dòng";
            sttHeader.classList.remove('all-selected');
        }
    }
};

window.clearRowSelection = function(shouldUpdate = true) {
    selectedStudyIndices.clear();
    lastSelectedDisplayIndex = null;
    if (shouldUpdate) {
        updateRowSelectionUI();
    }
};

window.clearSingleRowResult = function(wordIndex, event) {
    if (event) event.stopPropagation();
    try {
        clearStudyResultsForIndices([wordIndex]);
    } finally {
        if (selectedStudyIndices.has(wordIndex)) {
            selectedStudyIndices.delete(wordIndex);
        }
        updateRowSelectionUI();
    }
};

window.clearStudyResultsForIndices = function(indices, skipPushUndo = false) {
    if (!indices || indices.length === 0) return;
    const indexArray = Array.isArray(indices) ? indices : Array.from(indices);
    if (indexArray.length === 0) return;

    try {
        const savedAnswers = loadStudyAnswers(currentSetIndex);
        const savedResults = loadStudyResults(currentSetIndex);

        if (!skipPushUndo) {
            const itemsToRecord = [];
            indexArray.forEach(wordIndex => {
                const ans = savedAnswers[wordIndex] || '';
                const res = savedResults[wordIndex] || null;
                if (ans !== '' || res !== null) {
                    itemsToRecord.push({
                        wordIndex: wordIndex,
                        answer: ans,
                        result: res
                    });
                }
            });

            if (itemsToRecord.length > 0) {
                const desc = itemsToRecord.length === 1
                    ? `Xóa kết quả dòng #${itemsToRecord[0].wordIndex + 1}`
                    : `Xóa kết quả ${itemsToRecord.length} dòng`;
                pushUndoAction({
                    type: 'CLEAR_STUDY_RESULTS',
                    description: desc,
                    data: {
                        setIndex: currentSetIndex,
                        items: itemsToRecord
                    }
                });
            }
        }

        indexArray.forEach(wordIndex => {
            savedAnswers[wordIndex] = '';
            savedResults[wordIndex] = null;

            const input = document.querySelector(`#vocabTable .answer-input[data-index="${wordIndex}"]`);
            if (input) {
                input.value = '';
                input.classList.remove('input-correct', 'input-wrong', 'input-revealed');
            }

            const resultCell = document.querySelector(`.result-cell[data-result-for="${wordIndex}"]`);
            if (resultCell) {
                resultCell.innerHTML = `<button class="btn-show-hint" onclick="revealStudyAnswer(${wordIndex})" title="Xem đáp án (Ctrl+Enter hoặc F2)">💡 Đáp án</button>`;
            }
        });

        saveStudyAnswers(currentSetIndex, savedAnswers);
        saveStudyResults(currentSetIndex, savedResults);
        updateStudyStats();

        if (typeof showToast === 'function') {
            showToast(`Đã xóa kết quả của ${indexArray.length} hàng từ đã chọn.`);
        }
    } catch (e) {
        console.warn('Error clearing study results:', e);
    }
};

// Clear selected rows and automatically deselect! ("sau khi xóa thì hãy tự động bỏ chọn")
window.clearSelectedRowsResults = function() {
    if (selectedStudyIndices.size === 0) return;
    const toClear = Array.from(selectedStudyIndices);
    try {
        clearStudyResultsForIndices(toClear);
    } finally {
        // ALWAYS and unconditionally deselect all rows after clearing results!
        clearRowSelection();
    }
};

// Swap words direction (Anh <-> Việt) for specified row indices
window.swapStudyWordsForIndices = function(indices, skipPushUndo = false) {
    if (!indices || indices.length === 0) return;
    const indexArray = Array.isArray(indices) ? indices : Array.from(indices);
    if (indexArray.length === 0) return;

    const set = getCurrentSet();
    if (!set || !set.words) return;

    try {
        const savedAnswers = loadStudyAnswers(currentSetIndex);
        const savedResults = loadStudyResults(currentSetIndex);

        const itemsToRecord = [];

        indexArray.forEach(wordIndex => {
            const word = set.words[wordIndex];
            if (!word) return;

            const prevEng = word.eng;
            const prevVie = word.vie;
            const prevAns = savedAnswers[wordIndex] || '';
            const prevRes = savedResults[wordIndex] || null;

            itemsToRecord.push({
                wordIndex: wordIndex,
                prevEng: prevEng,
                prevVie: prevVie,
                prevAns: prevAns,
                prevRes: prevRes,
                isVirtual: !!set.isVirtualStarredSet,
                originalSetIndex: word._originalSetIndex,
                originalWordIndex: word._originalWordIndex
            });

            // Swap word properties
            word.eng = prevVie;
            word.vie = prevEng;

            // If virtual set, update underlying original set
            if (set.isVirtualStarredSet && typeof word._originalSetIndex === 'number') {
                const origSet = appData[word._originalSetIndex];
                if (origSet && origSet.words[word._originalWordIndex]) {
                    origSet.words[word._originalWordIndex].eng = word.eng;
                    origSet.words[word._originalWordIndex].vie = word.vie;
                }
            }

            // Clear previous study answer & result for this row so user can start practicing new direction
            savedAnswers[wordIndex] = '';
            savedResults[wordIndex] = null;
        });

        if (!skipPushUndo && itemsToRecord.length > 0) {
            const desc = itemsToRecord.length === 1
                ? `Đổi chiều Anh ⇄ Việt dòng #${itemsToRecord[0].wordIndex + 1}`
                : `Đổi chiều Anh ⇄ Việt ${itemsToRecord.length} dòng`;
            pushUndoAction({
                type: 'SWAP_WORDS',
                description: desc,
                data: {
                    setIndex: currentSetIndex,
                    items: itemsToRecord
                }
            });
        }

        saveAppData();
        saveStudyAnswers(currentSetIndex, savedAnswers);
        saveStudyResults(currentSetIndex, savedResults);

        renderStudyTable();
        updateStudyStats();

        if (typeof showToast === 'function') {
            showToast(`🔄 Đã đổi chiều Anh ⇄ Việt cho ${itemsToRecord.length} từ đã chọn.`);
        }
    } catch (e) {
        console.warn('Lỗi khi hoán đổi từ:', e);
    }
};

window.swapSelectedRowsWords = function() {
    if (selectedStudyIndices.size === 0) return;
    const toSwap = Array.from(selectedStudyIndices);
    try {
        swapStudyWordsForIndices(toSwap);
    } finally {
        clearRowSelection();
    }
};

window.swapAllWordsInCurrentSet = function() {
    const set = getCurrentSet();
    if (!set || !set.words || set.words.length === 0) return;
    if (confirm(`Bạn có chắc muốn đổi chiều Anh ⇄ Việt cho toàn bộ ${set.words.length} thuật ngữ trong học phần này không?`)) {
        const allIndices = set.words.map((_, i) => i);
        swapStudyWordsForIndices(allIndices);
    }
};

// Global Keyboard Handler for Undo/Redo & Row Selection Delete / Swap / Escape
document.addEventListener('keydown', (e) => {
    // 0. Level 2 Global Undo (Ctrl + Z) & Redo (Ctrl + Y or Ctrl + Shift + Z)
    const isUndo = (e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z') && !e.shiftKey;
    const isRedo = ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')) ||
                   ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'z' || e.key === 'Z'));

    if (isUndo || isRedo) {
        const activeEl = document.activeElement;
        const isInput = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA');

        if (isInput) {
            // Standard non-study input fields: preserve native browser undo/redo
            if (!activeEl.classList.contains('answer-input')) {
                return;
            }

            // In study answer-input: if typing text and not in multi-row select mode, allow native typing undo
            if (activeEl.value.trim() !== '' && selectedStudyIndices.size === 0) {
                return;
            }
        }

        e.preventDefault();
        if (isUndo) {
            performUndo();
        } else {
            performRedo();
        }
        return;
    }

    // 1. Delete or Backspace when rows are selected
    if ((e.key === 'Delete' || e.key === 'Backspace') && selectedStudyIndices.size > 0) {
        const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
        const isEditingNonStudyInput = (activeTag === 'input' || activeTag === 'textarea') && !document.activeElement.classList.contains('answer-input');
        if (!isEditingNonStudyInput) {
            e.preventDefault();
            clearSelectedRowsResults(); // Deletes and automatically deselects!
            return;
        }
    }

    // 2. Alt + X shortcut to swap words (or X when rows are selected without typing)
    const isAltX = (e.altKey && (e.key === 'x' || e.key === 'X'));
    const isKeyXWhenSelected = (e.key === 'x' || e.key === 'X') && !e.ctrlKey && !e.metaKey && !e.altKey && selectedStudyIndices.size > 0 && (!document.activeElement || (document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA'));

    if (isAltX || isKeyXWhenSelected) {
        if (selectedStudyIndices.size > 0) {
            e.preventDefault();
            swapSelectedRowsWords();
            return;
        } else if (document.activeElement && document.activeElement.classList.contains('answer-input')) {
            e.preventDefault();
            const wIdx = parseInt(document.activeElement.getAttribute('data-index'), 10);
            if (!isNaN(wIdx)) {
                swapStudyWordsForIndices([wIdx]);
            }
            return;
        }
    }

    // 3. Escape closes open modals or clears row selection
    if (e.key === 'Escape') {
        const cloudModal = document.getElementById('cloudDiagnosticModal');
        if (cloudModal && cloudModal.style.display !== 'none' && typeof closeCloudDiagnosticModal === 'function') {
            e.preventDefault();
            closeCloudDiagnosticModal();
            return;
        }
        const aiModal = document.getElementById('aiSettingsModal');
        if (aiModal && aiModal.style.display !== 'none' && typeof closeAiSettingsModal === 'function') {
            e.preventDefault();
            closeAiSettingsModal();
            return;
        }
        if (selectedStudyIndices.size > 0) {
            e.preventDefault();
            clearRowSelection();
            return;
        }
    }
});

window.clearStudyAnswers = function(skipPushUndo = false) {
    try {
        clearRowSelection(true);

        const savedAnswers = loadStudyAnswers(currentSetIndex);
        const savedResults = loadStudyResults(currentSetIndex);
        const hasData = (savedAnswers && savedAnswers.some(a => a)) || (savedResults && savedResults.some(r => r));

        if (!skipPushUndo && hasData) {
            pushUndoAction({
                type: 'CLEAR_ALL_STUDY_RESULTS',
                description: 'Xóa toàn bộ kết quả bài học',
                data: {
                    setIndex: currentSetIndex,
                    previousAnswers: [...savedAnswers],
                    previousResults: [...savedResults]
                }
            });
        }

        document.querySelectorAll('#vocabTable .answer-input').forEach(input => {
            input.value = '';
            input.classList.remove('input-correct', 'input-wrong', 'input-revealed');
        });
        document.querySelectorAll('#vocabTable .result-cell').forEach((cell, idx) => {
            const row = cell.closest('tr');
            const wordIdx = row && row.hasAttribute('data-word-index') ? parseInt(row.getAttribute('data-word-index'), 10) : idx;
            cell.innerHTML = `<button class="btn-show-hint" onclick="revealStudyAnswer(${wordIdx})" title="Xem đáp án (Ctrl+Enter hoặc F2)">💡 Đáp án</button>`;
        });
        clearStudyAnswersForSet(currentSetIndex);
        updateStudyStats();
        if (typeof showToast === 'function') {
            showToast('Đã xóa tất cả kết quả của bài học.');
        }
    } finally {
        clearRowSelection(true);
    }
};

window.toggleAutoSpeak = function() {
    isAutoSpeakEnabled = !isAutoSpeakEnabled;
    document.getElementById('speakIcon').textContent = isAutoSpeakEnabled ? '🔊' : '🔇';
    document.getElementById('speakStatusText').textContent = isAutoSpeakEnabled ? 'Đọc: BẬT' : 'Đọc: TẮT';
    saveNavState();
};

// --- MANAGEMENT TAB (DIRECT ADD, TXT FILE, BULK PASTE) ---

// 1. Direct Add Form
window.handleQuickAddWord = function(event) {
    event.preventDefault();
    const engInput = document.getElementById('quickEng');
    const patternInput = document.getElementById('quickPattern');
    const typeInput = document.getElementById('quickType');
    const vieInput = document.getElementById('quickVie');

    const eng = engInput.value.trim();
    const pattern = patternInput ? patternInput.value.trim() : '';
    const type = typeInput.value.trim();
    const vie = vieInput.value.trim();

    if (!eng || !vie) return;

    appData[currentSetIndex].words.push(buildWordObject(eng, pattern, type, vie));
    saveAppData();

    // Reset and focus
    engInput.value = '';
    if (patternInput) patternInput.value = '';
    typeInput.value = '';
    vieInput.value = '';
    engInput.focus();

    renderSetDetail();
};

// 2. TXT File Upload Handler
let uploadedParsedWords = [];

window.handleTxtFileSelect = function(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        const content = e.target.result;
        parseTxtContent(content, file.name);
    };
    reader.readAsText(file);
};

// Support drag and drop on dropzone
const dropZone = document.getElementById('fileDropZone');
if (dropZone) {
    ['dragenter', 'dragover'].forEach(eventName => {
        dropZone.addEventListener(eventName, (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropZone.classList.add('dragover');
        });
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropZone.classList.remove('dragover');
        });
    });

    dropZone.addEventListener('drop', (e) => {
        const file = e.dataTransfer.files[0];
        if (file && file.name.endsWith('.txt')) {
            const reader = new FileReader();
            reader.onload = function(ev) {
                parseTxtContent(ev.target.result, file.name);
            };
            reader.readAsText(file);
        } else {
            alert('Vui lòng chỉ chọn file văn bản .txt!');
        }
    });
}

function parseTxtContent(text, fileName) {
    const lines = text.split(/\r?\n/);
    uploadedParsedWords = [];

    lines.forEach(line => {
        const parsed = parseDelimitedWordLine(line, '#', true);
        if (parsed) {
            uploadedParsedWords.push(parsed);
        }
    });

    if (uploadedParsedWords.length > 0) {
        document.getElementById('fileStatusName').textContent = fileName;
        document.getElementById('fileParsedCount').textContent = `${uploadedParsedWords.length} từ hợp lệ`;
        document.getElementById('fileUploadSummary').style.display = 'block';
    } else {
        alert("Không tìm thấy dòng từ vựng hợp lệ theo định dạng 'từ # cấu trúc # loại từ # nghĩa' hoặc 'từ # loại từ # nghĩa'. Vui lòng kiểm tra lại file .txt!");
    }
}

window.applyUploadedWords = function() {
    if (uploadedParsedWords.length > 0) {
        appData[currentSetIndex].words.push(...uploadedParsedWords);
        saveAppData();
        renderSetDetail();
        cancelUploadedWords();
        alert(`Thành công! Đã thêm ${uploadedParsedWords.length} từ vựng từ file .txt vào học phần.`);
    }
};

window.cancelUploadedWords = function() {
    uploadedParsedWords = [];
    document.getElementById('fileUploadSummary').style.display = 'none';
    document.getElementById('txtFileInput').value = '';
};

// 3. Bulk Text Import with Live Preview
function updateBulkPreview() {
    const rawText = document.getElementById('bulkText').value;
    const termSep = document.getElementById('termSeparator').value || '#';
    let cardSep = document.getElementById('cardSeparator').value.replace(/\\n/g, '\n');
    const previewContainer = document.getElementById('previewContainer');
    const previewCountEl = document.getElementById('previewCount');

    if (!rawText.trim()) {
        previewContainer.innerHTML = '<p class="preview-empty">Nhập hoặc dán nội dung ở trên để xem trước thẻ từ vựng</p>';
        previewCountEl.textContent = '0';
        return;
    }

    const cards = rawText.split(cardSep);
    let validCount = 0;
    let html = '';

    cards.forEach(card => {
        const parsed = parseDelimitedWordLine(card, termSep, false);
        if (parsed) {
            validCount++;
            html += `
                <div class="preview-item">
                    <span class="preview-idx">${validCount}</span>
                    <div class="preview-col">
                        <strong>${escapeHtml(parsed.eng || '...')}</strong>
                        <small>Thuật ngữ</small>
                    </div>
                    <div class="preview-col" style="flex: 0.7;">
                        <span style="color: var(--primary-hover); font-weight: 600;">${escapeHtml(parsed.pattern || '-')}</span><br>
                        <small>Cấu trúc</small>
                    </div>
                    <div class="preview-col" style="flex: 0.55;">
                        <em>${escapeHtml(parsed.type || '-')}</em><br>
                        <small>Loại từ</small>
                    </div>
                    <div class="preview-col">
                        <strong>${escapeHtml(parsed.vie || '...')}</strong>
                        <small>Định nghĩa</small>
                    </div>
                </div>
            `;
        }
    });

    previewContainer.innerHTML = html || '<p class="preview-empty">Chưa có thẻ nào hợp lệ với ký tự ngăn cách này</p>';
    previewCountEl.textContent = validCount;
}

document.getElementById('bulkText').addEventListener('input', updateBulkPreview);
document.getElementById('termSeparator').addEventListener('input', updateBulkPreview);
document.getElementById('cardSeparator').addEventListener('change', updateBulkPreview);

window.importBulkText = function() {
    const rawText = document.getElementById('bulkText').value;
    const termSep = document.getElementById('termSeparator').value || '#';
    let cardSep = document.getElementById('cardSeparator').value.replace(/\\n/g, '\n');

    if (!rawText.trim()) {
        alert("Vui lòng dán nội dung từ vựng vào ô!");
        return;
    }

    const cards = rawText.split(cardSep);
    let addedCount = 0;

    cards.forEach(card => {
        const parsed = parseDelimitedWordLine(card, termSep, false);
        if (parsed) {
            appData[currentSetIndex].words.push(parsed);
            addedCount++;
        }
    });

    if (addedCount > 0) {
        saveAppData();
        document.getElementById('bulkText').value = '';
        updateBulkPreview();
        renderSetDetail();
        alert(`Thành công! Đã thêm ${addedCount} từ vựng vào học phần.`);
    } else {
        alert("Không tìm thấy từ vựng nào. Vui lòng kiểm tra lại ký tự ngăn cách giữa Từ và Nghĩa!");
    }
};

// 4. Export Current Set as .TXT
window.exportCurrentSetTxt = function() {
    const set = appData[currentSetIndex];
    if (!set || set.words.length === 0) {
        alert("Học phần này chưa có từ vựng nào để xuất!");
        return;
    }

    const lines = set.words.map(w => w.pattern
        ? `${w.eng} # ${w.pattern} # ${w.type || ''} # ${w.vie}`
        : `${w.eng} # ${w.type || ''} # ${w.vie}`);
    const content = lines.join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${set.title.replace(/[^a-zA-Z0-9_\u00C0-\u024F\u1EA0-\u1EF9]/g, '_')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
};

// --- WORDS LIST TAB ---
function renderWordListTable() {
    const set = getCurrentSet();
    const tbody = document.getElementById('wordListBody');
    const query = (document.getElementById('wordSearchInput').value || '').trim().toLowerCase();
    tbody.innerHTML = '';

    updateWordListTableHeaders();

    if (!set || set.words.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; padding: 30px; color: var(--text-muted);">Học phần này chưa có từ nào.</td></tr>`;
        return;
    }

    const filtered = set.words.map((w, originalIdx) => ({ w, originalIdx })).filter(({ w }) => {
        const matchesQuery = w.eng.toLowerCase().includes(query)
            || w.vie.toLowerCase().includes(query)
            || (w.pattern || '').toLowerCase().includes(query);
        const matchesStarred = !currentListFilterStarred || w.starred;
        return matchesQuery && matchesStarred;
    });

    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; padding: 20px; color: var(--text-muted);">Không tìm thấy từ vựng nào khớp với bộ lọc.</td></tr>`;
        return;
    }

    filtered.forEach(({ w, originalIdx }, displayIdx) => {
        const tr = document.createElement('tr');
        const isStarred = !!w.starred;
        if (isStarred) {
            tr.classList.add('row-starred');
        }
        tr.setAttribute('data-word-index', originalIdx);

        tr.innerHTML = `
            <td class="star-cell" style="text-align: center;">
                <button class="star-btn ${isStarred ? 'active' : ''}" onclick="toggleStarWord(${originalIdx}, event); renderWordListTable();" title="${isStarred ? 'Bỏ đánh dấu' : 'Đánh dấu cần ôn'}">
                    ${isStarred ? '⭐' : '☆'}
                </button>
            </td>
            <td style="color: var(--text-muted); font-weight: 600; text-align: center;">${displayIdx + 1}</td>
            <td>
                <div class="word-prompt">
                    <span>${escapeHtml(w.eng)}</span>
                    <button class="speak-icon-btn" onclick="speakWord('${escapeJsString(w.eng)}')" title="Phát âm">🔊</button>
                </div>
            </td>
            <td>${renderPatternColumnCellHtml(w.pattern)}</td>
            <td><span class="type-badge">${escapeHtml(w.type || '-')}</span></td>
            <td>${escapeHtml(w.vie)}</td>
            <td style="text-align: center;">
                <button class="btn btn-outline btn-sm" onclick="openEditWordModal(${originalIdx})">Sửa</button>
                <button class="btn btn-ghost btn-sm" onclick="openDeleteWordModal(${originalIdx})" style="color: var(--danger);">Xóa</button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

window.toggleListStarredFilter = function() {
    currentListFilterStarred = !currentListFilterStarred;
    const btn = document.getElementById('listFilterStarredBtn');
    if (btn) {
        btn.classList.toggle('active', currentListFilterStarred);
    }
    renderWordListTable();
};

window.filterWordList = function() {
    renderWordListTable();
};

// ==========================================================================
// 5. TAB KIỂM TRA (CUSTOM TEST / MULTI-SET QUIZ WITH SHUFFLE & SLIDER)
// ==========================================================================

function initTestSetup() {
    document.getElementById('testSetupScreen').style.display = 'block';
    document.getElementById('testActiveScreen').style.display = 'none';
    document.getElementById('testResultScreen').style.display = 'none';

    renderTestSetsSelection();
}

function renderTestSetsSelection() {
    const container = document.getElementById('testSetsSelectList');
    container.innerHTML = '';

    if (appData.length === 0) {
        container.innerHTML = `<p style="padding: 20px; color: var(--text-muted);">Chưa có học phần nào trong thư viện.</p>`;
        updateTestSummaryCounts();
        return;
    }

    appData.forEach((set, index) => {
        const isDefaultChecked = activeTestState.selectedSetIndices.length === 0 ? true : activeTestState.selectedSetIndices.includes(index);
        const isPhrase = isPhraseSet(set);

        const item = document.createElement('label');
        item.className = `select-set-item ${isDefaultChecked ? 'selected' : ''}`;
        item.innerHTML = `
            <div class="set-check-wrap">
                <input type="checkbox" class="custom-checkbox" value="${index}" ${isDefaultChecked ? 'checked' : ''} onchange="handleSetSelectionChange()">
                <div>
                    <div class="set-check-title">${isPhrase ? '🧩 ' : ''}${escapeHtml(set.title)}</div>
                    <div class="set-check-meta">📁 ${escapeHtml(set.folder || 'Chưa phân loại')} • ${isPhrase ? 'Bộ cụm từ' : 'Học phần từ vựng'}</div>
                </div>
            </div>
            <span class="badge ${set.words.length > 0 ? 'badge-info' : 'badge-danger'}">${set.words.length} ${isPhrase ? 'cụm' : 'từ'}</span>
        `;
        container.appendChild(item);
    });

    handleSetSelectionChange();
}

window.handleSetSelectionChange = function() {
    const checkboxes = document.querySelectorAll('#testSetsSelectList input[type="checkbox"]');
    const selected = [];
    checkboxes.forEach(cb => {
        const label = cb.closest('.select-set-item');
        if (cb.checked) {
            selected.push(parseInt(cb.value));
            label?.classList.add('selected');
        } else {
            label?.classList.remove('selected');
        }
    });

    activeTestState.selectedSetIndices = selected;
    updateTestSummaryCounts();
};

window.selectAllSetsForTest = function(shouldSelectAll) {
    const checkboxes = document.querySelectorAll('#testSetsSelectList input[type="checkbox"]');
    checkboxes.forEach(cb => cb.checked = shouldSelectAll);
    handleSetSelectionChange();
};

window.handleTestStarredFilterChange = function() {
    updateTestSummaryCounts();
};

function updateTestSummaryCounts() {
    const selectedSets = activeTestState.selectedSetIndices.map(i => appData[i]).filter(Boolean);
    const onlyStarred = document.getElementById('testOptOnlyStarred') ? document.getElementById('testOptOnlyStarred').checked : false;

    let totalWords = 0;
    if (onlyStarred) {
        selectedSets.forEach(s => {
            (s.words || []).forEach(w => {
                if (w.starred) totalWords++;
            });
        });
    } else {
        totalWords = selectedSets.reduce((sum, s) => sum + s.words.length, 0);
    }

    document.getElementById('testSummarySetsCount').textContent = selectedSets.length;
    document.getElementById('testSummaryTotalWords').textContent = totalWords;

    const countInput = document.getElementById('testWordCountInput');
    const countRange = document.getElementById('testWordCountRange');

    countRange.max = Math.max(totalWords, 1);
    countInput.max = Math.max(totalWords, 1);

    // Adjust value if exceeds max or is 0
    let currentVal = parseInt(countInput.value) || 10;
    if (totalWords === 0) {
        currentVal = 0;
    } else if (currentVal > totalWords || currentVal === 0) {
        currentVal = Math.min(10, totalWords);
    }

    countInput.value = currentVal;
    countRange.value = currentVal;

    document.getElementById('btnStartTest').disabled = totalWords === 0;
}

window.syncTestWordCount = function(source) {
    const countInput = document.getElementById('testWordCountInput');
    const countRange = document.getElementById('testWordCountRange');

    if (source === 'input') {
        let val = parseInt(countInput.value) || 1;
        const max = parseInt(countInput.max) || 100;
        if (val > max) val = max;
        if (val < 1) val = 1;
        countRange.value = val;
    } else {
        countInput.value = countRange.value;
    }
};

window.setQuickTestCount = function(val) {
    const countInput = document.getElementById('testWordCountInput');
    const countRange = document.getElementById('testWordCountRange');
    const max = parseInt(countRange.max) || 1;

    let target = val === 'all' ? max : parseInt(val);
    if (target > max) target = max;
    if (target < 1) target = 1;

    countInput.value = target;
    countRange.value = target;
};

// Shortcut: Start test immediately with current set
window.startTestWithCurrentSet = function() {
    activeTestState.selectedSetIndices = [currentSetIndex];
    navigateTo('test');
};

// START CUSTOM TEST EXECUTION
window.startCustomTest = function() {
    const selectedIndices = activeTestState.selectedSetIndices;
    if (selectedIndices.length === 0) {
        alert("Vui lòng tích chọn ít nhất 1 học phần để kiểm tra!");
        return;
    }

    const onlyStarred = document.getElementById('testOptOnlyStarred') ? document.getElementById('testOptOnlyStarred').checked : false;

    // Pool all words from selected sets
    let pool = [];
    selectedIndices.forEach(idx => {
        const set = appData[idx];
        if (set && set.words.length > 0) {
            set.words.forEach(w => {
                if (!onlyStarred || w.starred) {
                    pool.push({
                        eng: w.eng,
                        pattern: w.pattern || '',
                        type: w.type || '',
                        vie: w.vie,
                        starred: !!w.starred,
                        sourceSet: set.title
                    });
                }
            });
        }
    });

    if (pool.length === 0) {
        if (onlyStarred) {
            alert("Các học phần đã chọn chưa có từ nào được đánh dấu ⭐. Vui lòng đánh dấu từ trước hoặc bỏ chọn tùy chọn 'Chỉ kiểm tra từ đã đánh dấu'!");
        } else {
            alert("Các học phần đã chọn không có từ vựng nào!");
        }
        return;
    }

    // Options
    const shouldShuffle = document.getElementById('testOptShuffle').checked;
    const direction = document.getElementById('testOptDirection').value;
    const autoSpeak = document.getElementById('testOptAutoSpeak').checked;
    const layout = document.getElementById('testOptLayout').value;
    const requestedCount = parseInt(document.getElementById('testWordCountInput').value) || pool.length;

    if (shouldShuffle) {
        pool = shuffleArray(pool);
    }

    const testQuestions = pool.slice(0, Math.min(requestedCount, pool.length));

    // Save into state
    activeTestState.questions = testQuestions;
    activeTestState.currentIndex = 0;
    activeTestState.direction = direction;
    activeTestState.layout = layout;
    activeTestState.autoSpeak = autoSpeak;
    activeTestState.answers = new Array(testQuestions.length).fill('');
    activeTestState.results = new Array(testQuestions.length).fill(null);
    activeTestState.wrongQuestions = [];

    // Switch screens
    document.getElementById('testSetupScreen').style.display = 'none';
    document.getElementById('testActiveScreen').style.display = 'block';
    document.getElementById('testResultScreen').style.display = 'none';

    // Toggle layout container
    document.getElementById('testLayoutTable').style.display = layout === 'table' ? 'block' : 'none';
    document.getElementById('testLayoutCard').style.display = layout === 'card' ? 'block' : 'none';

    document.getElementById('testProgressTotal').textContent = testQuestions.length;
    updateTestLiveStats();

    if (layout === 'table') {
        renderTestTable();
    } else {
        renderTestFocusCard();
    }
};

// --- TEST IN TABLE SHEET MODE ---
function renderTestTable() {
    const tbody = document.getElementById('testTableBody');
    tbody.innerHTML = '';

    activeTestState.questions.forEach((q, index) => {
        const promptText = activeTestState.direction === 'en-vi' ? q.eng : q.vie;
        const patternColHtml = activeTestState.direction === 'en-vi'
            ? renderPatternColumnCellHtml(q.pattern)
            : '<span class="cell-muted-dash">-</span>';
        const answerPlaceholder = activeTestState.direction === 'en-vi' ? 'Nhập nghĩa tiếng Việt...' : 'Nhập từ tiếng Anh...';
        const speakBtn = activeTestState.direction === 'en-vi'
            ? `<button class="speak-icon-btn" onclick="speakWord('${escapeJsString(q.eng)}')" title="Phát âm">🔊</button>`
            : '';

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="color: var(--text-muted); font-weight: 600;">${index + 1}</td>
            <td>
                <div class="word-prompt">
                    <span>${escapeHtml(promptText)}</span>
                    ${speakBtn}
                </div>
            </td>
            <td>${patternColHtml}</td>
            <td>
                <span class="type-badge">${escapeHtml(q.type || '-')}</span>
                <span style="font-size: 11px; color: var(--text-subtle); display: block; margin-top: 2px;">${escapeHtml(q.sourceSet)}</span>
            </td>
            <td>
                <input type="text" class="answer-input test-ans-input" placeholder="${answerPlaceholder}" data-test-idx="${index}" value="${escapeHtml(activeTestState.answers[index] || '')}">
            </td>
            <td class="result-cell" data-test-res-idx="${index}"></td>
        `;
        tbody.appendChild(tr);
    });

    setupTestTableEvents();

    // Focus first input
    const firstInput = document.querySelector('.test-ans-input[data-test-idx="0"]');
    firstInput?.focus();
}

function setupTestTableEvents() {
    const inputs = document.querySelectorAll('.test-ans-input');

    inputs.forEach((input, index) => {
        if (input.value.trim() !== '') {
            checkTestQuestionAnswer(input, index);
        }

        input.addEventListener('focus', () => {
            const q = activeTestState.questions[index];
            if (activeTestState.autoSpeak && activeTestState.direction === 'en-vi' && q) {
                speakWord(q.eng);
            }
        });

        input.addEventListener('input', () => {
            activeTestState.answers[index] = input.value;
            // Clear any previous evaluation while actively typing
            activeTestState.results[index] = null;
            const resultCell = document.querySelector(`.result-cell[data-test-res-idx="${index}"]`);
            if (resultCell) resultCell.innerHTML = '';
            input.classList.remove('input-correct', 'input-wrong');
            updateTestLiveStats();
        });

        input.addEventListener('keydown', (e) => {
            // Shortcut to reveal answer in test: F2, Ctrl+Enter, Alt+Enter
            if (e.key === 'F2' || ((e.ctrlKey || e.altKey) && e.key === 'Enter')) {
                e.preventDefault();
                revealTestQuestionAnswer(index);
                return;
            }

            if (e.key === 'Tab') {
                e.preventDefault();
                const q = activeTestState.questions[index];
                if (q) speakWord(q.eng);
            } else if (e.key === 'Enter') {
                checkTestQuestionAnswer(input, index);
                if (index + 1 < inputs.length) {
                    inputs[index + 1].focus();
                } else {
                    // Check if all are answered
                    const allAnswered = activeTestState.results.every(r => r !== null);
                    if (allAnswered) {
                        finishTest(false);
                    }
                }
            } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (index + 1 < inputs.length) inputs[index + 1].focus();
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (index - 1 >= 0) inputs[index - 1].focus();
            }
        });
    });
}

function revealTestQuestionAnswer(index) {
    const q = activeTestState.questions[index];
    const input = document.querySelector(`.test-ans-input[data-test-idx="${index}"]`);
    const resultCell = document.querySelector(`.result-cell[data-test-res-idx="${index}"]`);
    const expected = activeTestState.direction === 'en-vi' ? q.vie : q.eng;
    const expectedPatternHtml = activeTestState.direction === 'vi-en' ? renderPatternBadgeHtml(q.pattern) : '';

    activeTestState.results[index] = false;
    if (resultCell) {
        resultCell.innerHTML = `<span class="result-revealed">💡 Đáp án:</span> <span class="result-expected">(${escapeHtml(expected)}${expectedPatternHtml})</span>`;
    }
    if (input) {
        input.classList.add('input-wrong');
        input.classList.remove('input-correct');
    }
    updateTestLiveStats();
}

function checkTestQuestionAnswer(input, index) {
    const q = activeTestState.questions[index];
    const userAns = input.value.trim().toLowerCase();
    const correctTarget = activeTestState.direction === 'en-vi' ? q.vie.toLowerCase() : q.eng.toLowerCase();
    const resultCell = document.querySelector(`.result-cell[data-test-res-idx="${index}"]`);

    activeTestState.answers[index] = input.value;

    if (userAns === '') {
        activeTestState.results[index] = null;
        if (resultCell) resultCell.innerHTML = '';
        input.classList.remove('input-correct', 'input-wrong');
    } else if (isAnswerFuzzyMatch(userAns, correctTarget)) {
        activeTestState.results[index] = true;
        if (resultCell) resultCell.innerHTML = `<span class="result-correct">✅ Đúng</span>`;
        input.classList.add('input-correct');
        input.classList.remove('input-wrong');
    } else {
        activeTestState.results[index] = false;
        const expected = activeTestState.direction === 'en-vi' ? q.vie : q.eng;
        const expectedPatternHtml = activeTestState.direction === 'vi-en' ? renderPatternBadgeHtml(q.pattern) : '';
        if (resultCell) resultCell.innerHTML = `<span class="result-wrong">❌ Sai</span> <span class="result-expected">(${escapeHtml(expected)}${expectedPatternHtml})</span>`;
        input.classList.add('input-wrong');
        input.classList.remove('input-correct');
    }

    updateTestLiveStats();
}

// --- TEST IN CARD FOCUS MODE ---
function renderTestFocusCard() {
    const idx = activeTestState.currentIndex;
    const q = activeTestState.questions[idx];
    if (!q) {
        finishTest(false);
        return;
    }

    const promptText = activeTestState.direction === 'en-vi' ? q.eng : q.vie;
    const answerPlaceholder = activeTestState.direction === 'en-vi' ? 'Nhập nghĩa tiếng Việt rồi Enter...' : 'Nhập từ tiếng Anh rồi Enter...';

    document.getElementById('cardSourceBadge').textContent = q.sourceSet;
    document.getElementById('cardPosBadge').textContent = `Câu ${idx + 1} / ${activeTestState.questions.length}`;
    document.getElementById('cardPromptWord').innerHTML = activeTestState.direction === 'en-vi'
        ? `${escapeHtml(promptText)}${renderPatternBadgeHtml(q.pattern, 'is-focus')}`
        : escapeHtml(promptText);
    document.getElementById('cardPromptType').textContent = q.type ? `Loại từ: (${q.type})` : '';

    const speakBtn = document.getElementById('cardSpeakBtn');
    if (activeTestState.direction === 'en-vi') {
        speakBtn.style.display = 'flex';
    } else {
        speakBtn.style.display = 'none';
    }

    const input = document.getElementById('cardAnswerInput');
    input.placeholder = answerPlaceholder;
    input.value = activeTestState.answers[idx] || '';
    input.classList.remove('input-correct', 'input-wrong');

    document.getElementById('cardFeedbackBox').style.display = 'none';
    input.disabled = false;
    document.getElementById('cardSubmitBtn').style.display = 'inline-flex';

    input.focus();

    if (activeTestState.autoSpeak && activeTestState.direction === 'en-vi') {
        speakWord(q.eng);
    }
}

window.speakCurrentCardWord = function() {
    const idx = activeTestState.currentIndex;
    const q = activeTestState.questions[idx];
    if (q) speakWord(q.eng);
};

window.submitCardAnswer = function() {
    const idx = activeTestState.currentIndex;
    const q = activeTestState.questions[idx];
    const input = document.getElementById('cardAnswerInput');
    const userAns = input.value.trim().toLowerCase();
    const correctTarget = activeTestState.direction === 'en-vi' ? q.vie.toLowerCase() : q.eng.toLowerCase();
    const expected = activeTestState.direction === 'en-vi' ? q.vie : q.eng;

    if (!userAns) return;

    activeTestState.answers[idx] = input.value;
    const isCorrect = isAnswerFuzzyMatch(userAns, correctTarget);
    activeTestState.results[idx] = isCorrect;

    // Show feedback
    const feedbackBox = document.getElementById('cardFeedbackBox');
    const feedbackIcon = document.getElementById('cardFeedbackIcon');
    const feedbackStatus = document.getElementById('cardFeedbackStatus');
    const feedbackDetail = document.getElementById('cardFeedbackCorrect');

    feedbackBox.style.display = 'flex';
    input.disabled = true;
    document.getElementById('cardSubmitBtn').style.display = 'none';

    const expectedHtml = activeTestState.direction === 'vi-en'
        ? `${escapeHtml(expected)}${renderPatternBadgeHtml(q.pattern)}`
        : escapeHtml(expected);

    if (isCorrect) {
        feedbackIcon.textContent = '✅';
        feedbackStatus.textContent = 'Chính xác!';
        feedbackStatus.className = 'feedback-status text-success';
        feedbackDetail.innerHTML = `Đáp án: ${expectedHtml}`;
        input.classList.add('input-correct');
    } else {
        feedbackIcon.textContent = '❌';
        feedbackStatus.textContent = 'Chưa chính xác!';
        feedbackStatus.className = 'feedback-status text-danger';
        feedbackDetail.innerHTML = `Đáp án đúng là: ${expectedHtml}`;
        input.classList.add('input-wrong');
    }

    updateTestLiveStats();

    // Focus next button
    document.getElementById('cardNextBtn').focus();
};

window.goToNextCard = function() {
    if (activeTestState.currentIndex + 1 < activeTestState.questions.length) {
        activeTestState.currentIndex++;
        renderTestFocusCard();
    } else {
        finishTest(false);
    }
};

// Enter key binding in focus card
document.getElementById('cardAnswerInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        submitCardAnswer();
    }
});

function updateTestLiveStats() {
    const total = activeTestState.questions.length;
    let correct = 0;
    let wrong = 0;
    let answered = 0;

    activeTestState.results.forEach(res => {
        if (res === true) { correct++; answered++; }
        else if (res === false) { wrong++; answered++; }
    });

    document.getElementById('testLiveCorrect').textContent = correct;
    document.getElementById('testLiveWrong').textContent = wrong;
    document.getElementById('testProgressDone').textContent = answered;

    const percent = answered > 0 ? Math.round((correct / answered) * 100) : 0;
    document.getElementById('testLivePercent').textContent = `${percent}%`;

    const progressPct = total > 0 ? Math.round((answered / total) * 100) : 0;
    document.getElementById('testProgressBar').style.width = `${progressPct}%`;
}

window.toggleTestAutoSpeak = function() {
    activeTestState.autoSpeak = !activeTestState.autoSpeak;
    const btn = document.getElementById('btnTestToggleSpeak');
    btn.innerHTML = activeTestState.autoSpeak ? '🔊 Đọc: BẬT' : '🔇 Đọc: TẮT';
};

window.confirmQuitTest = function() {
    if (confirm("Bạn có chắc chắn muốn dừng bài kiểm tra này không?")) {
        backToTestSetup();
    }
};

// FINISH & SUMMARY
window.finishTest = function(promptConfirm = false) {
    if (promptConfirm) {
        const answeredCount = activeTestState.results.filter(r => r !== null).length;
        const total = activeTestState.questions.length;
        if (answeredCount < total) {
            if (!confirm(`Bạn mới trả lời ${answeredCount}/${total} câu. Bạn có chắc muốn nộp bài sớm không?`)) {
                return;
            }
        }
    }

    // Tally wrong questions
    activeTestState.wrongQuestions = [];
    activeTestState.questions.forEach((q, idx) => {
        if (activeTestState.results[idx] !== true) {
            activeTestState.wrongQuestions.push(q);
        }
    });

    const total = activeTestState.questions.length;
    const correct = activeTestState.results.filter(r => r === true).length;
    const wrong = total - correct;
    const percent = total > 0 ? Math.round((correct / total) * 100) : 0;

    document.getElementById('testActiveScreen').style.display = 'none';
    document.getElementById('testResultScreen').style.display = 'block';

    document.getElementById('resultScorePercent').textContent = `${percent}%`;
    document.getElementById('resultCorrectCount').textContent = correct;
    document.getElementById('resultWrongCount').textContent = wrong;
    document.getElementById('resultTotalQuestions').textContent = total;

    // Headline & Trophy Icon
    const trophy = document.getElementById('resultTrophyIcon');
    const headline = document.getElementById('resultHeadline');
    const sub = document.getElementById('resultSub');

    if (percent === 100) {
        trophy.textContent = '🌟';
        headline.textContent = 'Hoàn hảo tuyệt đối!';
        sub.textContent = 'Bạn đã trả lời đúng tất cả các từ trong bài kiểm tra này!';
    } else if (percent >= 80) {
        trophy.textContent = '🎉';
        headline.textContent = 'Kết quả rất xuất sắc!';
        sub.textContent = 'Khả năng ghi nhớ từ vựng của bạn rất vững vàng.';
    } else if (percent >= 50) {
        trophy.textContent = '👍';
        headline.textContent = 'Đạt kết quả khá!';
        sub.textContent = 'Hãy ôn luyện lại các từ sai để củng cố thêm trí nhớ nhé.';
    } else {
        trophy.textContent = '💪';
        headline.textContent = 'Cần cố gắng thêm!';
        sub.textContent = 'Đừng nản lòng, từ vựng cần được lặp đi lặp lại nhiều lần.';
    }

    // Render list of wrong words
    const wrongBox = document.getElementById('wrongWordsReviewSection');
    const wrongList = document.getElementById('wrongWordsList');
    const btnWrongOnly = document.getElementById('btnReviewWrongOnly');

    if (activeTestState.wrongQuestions.length > 0) {
        wrongBox.style.display = 'block';
        btnWrongOnly.style.display = 'inline-flex';
        wrongList.innerHTML = '';

        activeTestState.wrongQuestions.forEach(q => {
            const item = document.createElement('div');
            item.className = 'wrong-word-item';
            item.innerHTML = `
                <div>
                    <strong>${escapeHtml(q.eng)}</strong>${renderPatternBadgeHtml(q.pattern)}
                    <span class="type-badge">${escapeHtml(q.type || '')}</span>
                    <button class="speak-icon-btn" onclick="speakWord('${escapeJsString(q.eng)}')" title="Phát âm">🔊</button>
                </div>
                <div style="color: var(--text-muted);">
                    Đáp án đúng: <strong style="color: var(--text-main);">${escapeHtml(q.vie)}</strong>
                </div>
            `;
            wrongList.appendChild(item);
        });
    } else {
        wrongBox.style.display = 'none';
        btnWrongOnly.style.display = 'none';
    }
};

window.restartSameTest = function() {
    activeTestState.currentIndex = 0;
    activeTestState.answers = new Array(activeTestState.questions.length).fill('');
    activeTestState.results = new Array(activeTestState.questions.length).fill(null);

    document.getElementById('testResultScreen').style.display = 'none';
    document.getElementById('testActiveScreen').style.display = 'block';

    updateTestLiveStats();

    if (activeTestState.layout === 'table') {
        renderTestTable();
    } else {
        renderTestFocusCard();
    }
};

window.testWrongWordsOnly = function() {
    if (activeTestState.wrongQuestions.length === 0) return;

    activeTestState.questions = shuffleArray([...activeTestState.wrongQuestions]);
    activeTestState.currentIndex = 0;
    activeTestState.answers = new Array(activeTestState.questions.length).fill('');
    activeTestState.results = new Array(activeTestState.questions.length).fill(null);

    document.getElementById('testResultScreen').style.display = 'none';
    document.getElementById('testActiveScreen').style.display = 'block';

    document.getElementById('testProgressTotal').textContent = activeTestState.questions.length;
    updateTestLiveStats();

    if (activeTestState.layout === 'table') {
        renderTestTable();
    } else {
        renderTestFocusCard();
    }
};

window.backToTestSetup = function() {
    initTestSetup();
};

// ==========================================================================
// 6. MODALS LOGIC (EDIT / DELETE WORD, SET, ETC.)
// ==========================================================================

// Edit Word Modal
let wordIdxToEdit = -1;
window.openEditWordModal = function(index) {
    wordIdxToEdit = index;
    const word = appData[currentSetIndex].words[index];
    if (!word) return;

    document.getElementById('editEng').value = word.eng;
    const patternInput = document.getElementById('editPattern');
    if (patternInput) patternInput.value = word.pattern || '';
    document.getElementById('editType').value = word.type || '';
    document.getElementById('editVie').value = word.vie;
    document.getElementById('editWordModal').style.display = 'flex';
};

window.closeEditWordModal = function() {
    document.getElementById('editWordModal').style.display = 'none';
    wordIdxToEdit = -1;
};

document.getElementById('btnSaveWordEdit').onclick = function() {
    if (wordIdxToEdit > -1) {
        const eng = document.getElementById('editEng').value.trim();
        const patternEl = document.getElementById('editPattern');
        const pattern = patternEl ? patternEl.value.trim() : '';
        const type = document.getElementById('editType').value.trim();
        const vie = document.getElementById('editVie').value.trim();
        const existing = appData[currentSetIndex].words[wordIdxToEdit];

        if (eng && vie) {
            appData[currentSetIndex].words[wordIdxToEdit] = buildWordObject(eng, pattern, type, vie, !!existing?.starred);
            saveAppData();
            renderSetDetail();
            closeEditWordModal();
        }
    }
};

// Delete Word Modal
let wordIdxToDelete = -1;
window.openDeleteWordModal = function(index) {
    wordIdxToDelete = index;
    const word = appData[currentSetIndex].words[index];
    document.getElementById('deleteWordPrompt').innerHTML = `Bạn có chắc chắn muốn xóa từ <strong>"${escapeHtml(word.eng)}"</strong> khỏi học phần?`;
    document.getElementById('deleteWordModal').style.display = 'flex';
};

window.closeDeleteWordModal = function() {
    document.getElementById('deleteWordModal').style.display = 'none';
    wordIdxToDelete = -1;
};

document.getElementById('btnConfirmDeleteWord').onclick = function() {
    if (wordIdxToDelete > -1 && appData[currentSetIndex]?.words[wordIdxToDelete]) {
        const deletedWord = JSON.parse(JSON.stringify(appData[currentSetIndex].words[wordIdxToDelete]));

        // Sync saved study answers & results
        const saved = loadStudyAnswers(currentSetIndex);
        const deletedAns = (saved && saved[wordIdxToDelete]) ? saved[wordIdxToDelete] : '';
        if (saved && saved.length > wordIdxToDelete) {
            saved.splice(wordIdxToDelete, 1);
            saveStudyAnswers(currentSetIndex, saved);
        }
        const results = loadStudyResults(currentSetIndex);
        const deletedRes = (results && results[wordIdxToDelete]) ? results[wordIdxToDelete] : null;
        if (results && results.length > wordIdxToDelete) {
            results.splice(wordIdxToDelete, 1);
            saveStudyResults(currentSetIndex, results);
        }

        appData[currentSetIndex].words.splice(wordIdxToDelete, 1);
        saveAppData();

        pushUndoAction({
            type: 'DELETE_WORD',
            description: `Xóa từ "${deletedWord.eng || 'thuật ngữ'}"`,
            data: {
                setIndex: currentSetIndex,
                wordIndex: wordIdxToDelete,
                word: deletedWord,
                savedAnswer: deletedAns,
                savedResult: deletedRes
            }
        });

        renderSetDetail();
        closeDeleteWordModal();
    }
};

// Edit Set Modal
let setIdxToEdit = -1;
window.openEditSetModal = function(index) {
    setIdxToEdit = index;
    const set = appData[index];
    document.getElementById('editSetTitleInput').value = set.title;

    const folderSelect = document.getElementById('editSetFolderSelect');
    folderSelect.innerHTML = '';
    folderData.forEach(folder => {
        const fName = typeof folder === 'string' ? folder : folder.name;
        const fIcon = typeof folder === 'string' ? '📁' : (folder.icon || '📁');
        folderSelect.innerHTML += `<option value="${escapeHtml(fName)}" ${set.folder === fName ? 'selected' : ''}>${fIcon} ${escapeHtml(fName)}</option>`;
    });

    const typeSelect = document.getElementById('editSetTypeSelect');
    if (typeSelect) {
        typeSelect.value = isPhraseSet(set) ? 'phrase' : 'vocab';
    }

    document.getElementById('editSetModal').style.display = 'flex';
};

window.closeEditSetModal = function() {
    document.getElementById('editSetModal').style.display = 'none';
    setIdxToEdit = -1;
};

document.getElementById('btnSaveSetInfo').onclick = function() {
    if (setIdxToEdit > -1) {
        const newTitle = document.getElementById('editSetTitleInput').value.trim();
        const newFolder = document.getElementById('editSetFolderSelect').value;
        const typeSelect = document.getElementById('editSetTypeSelect');
        const newType = typeSelect ? typeSelect.value : (appData[setIdxToEdit].setType || 'vocab');

        if (newTitle) {
            appData[setIdxToEdit].title = newTitle;
            appData[setIdxToEdit].folder = newFolder;
            appData[setIdxToEdit].setType = newType === 'phrase' ? 'phrase' : 'vocab';
            saveAppData();
            renderLibrary();
            closeEditSetModal();
        }
    }
};

// Delete Set Modal
let setIdxToDelete = -1;
window.openDeleteSetModal = function(index) {
    setIdxToDelete = index;
    const set = appData[index];
    document.getElementById('deleteSetMessage').innerHTML = `Xóa học phần <strong>"${escapeHtml(set.title)}"</strong> cùng toàn bộ ${set.words.length} thuật ngữ?`;
    document.getElementById('deleteSetModal').style.display = 'flex';
};

window.closeDeleteSetModal = function() {
    document.getElementById('deleteSetModal').style.display = 'none';
    setIdxToDelete = -1;
};

document.getElementById('btnConfirmDeleteSet').onclick = function() {
    if (setIdxToDelete > -1 && appData[setIdxToDelete]) {
        const deletedSet = JSON.parse(JSON.stringify(appData[setIdxToDelete]));
        const savedAns = loadStudyAnswers(setIdxToDelete);
        const savedRes = loadStudyResults(setIdxToDelete);

        clearStudyAnswersForSet(setIdxToDelete);
        appData.splice(setIdxToDelete, 1);
        saveAppData();

        pushUndoAction({
            type: 'DELETE_SET',
            description: `Xóa học phần "${deletedSet.title}"`,
            data: {
                setIndex: setIdxToDelete,
                set: deletedSet,
                savedAnswers: savedAns,
                savedResults: savedRes
            }
        });

        if (currentSetIndex >= appData.length) {
            currentSetIndex = Math.max(0, appData.length - 1);
        }
        saveNavState();
        renderLibrary();
        closeDeleteSetModal();
    }
};

// ==========================================================================
// 7. SAMPLE DATA & EXPORT/IMPORT MODAL
// ==========================================================================

window.openSampleDataModal = function() {
    document.getElementById('sampleDataModal').style.display = 'flex';
};

window.closeSampleDataModal = function() {
    document.getElementById('sampleDataModal').style.display = 'none';
};

window.loadPresetSampleData = function() {
    if (confirm("Nạp thêm 3 bộ từ vựng mẫu TOEIC chuẩn vào danh sách học phần của bạn?")) {
        SAMPLE_PRESETS.forEach(preset => {
            appData.push(JSON.parse(JSON.stringify(preset)));
            if (!folderData.some(f => f.name === preset.folder)) {
                let color = '#3b82f6';
                let icon = '📚';
                if (preset.folder.includes('công sở') || preset.folder.includes('Văn phòng')) {
                    color = '#10b981';
                    icon = '💼';
                }
                folderData.push({ name: preset.folder, color, icon });
            }
        });
        saveAppData();
        saveFolderData();
        renderLibrary();
        closeSampleDataModal();
        alert("Đã nạp thành công 3 bộ từ mẫu TOEIC!");
    }
};

window.exportAllDataJson = function() {
    const backup = {
        appData,
        folderData,
        exportDate: new Date().toISOString()
    };
    const jsonStr = JSON.stringify(backup, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vocabmaster_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
};

window.importAllDataJson = function(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const data = JSON.parse(e.target.result);
            if (data.appData && Array.isArray(data.appData)) {
                appData = data.appData;
                folderData = normalizeFolderData(data.folderData || ["Chưa phân loại"]);
                saveAppData();
                saveFolderData();
                renderLibrary();
                closeSampleDataModal();
                alert("Khôi phục dữ liệu từ JSON thành công!");
            } else {
                alert("File JSON không đúng cấu trúc sao lưu của ứng dụng.");
            }
        } catch (err) {
            alert("Lỗi khi đọc file JSON: " + err.message);
        }
    };
    reader.readAsText(file);
};

// ==========================================================================
// 8. UTILITIES (TTS, FUZZY MATCH, ESCAPING, SHUFFLE)
// ==========================================================================

window.speakWord = function(text, lang = null) {
    if (!text) return;
    if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        if (lang) {
            utterance.lang = lang;
        } else {
            const viRegex = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
            utterance.lang = viRegex.test(text) ? 'vi-VN' : 'en-US';
        }
        utterance.rate = 0.9;
        window.speechSynthesis.speak(utterance);
    }
};

function isAnswerFuzzyMatch(userInput, target) {
    const cleanUser = userInput.trim().toLowerCase();
    const cleanTarget = target.trim().toLowerCase();
    if (!cleanUser || !cleanTarget) return false;
    if (cleanUser === cleanTarget) return true;

    // Split by comma, semicolon, slash, or newline
    const candidateParts = new Set();
    
    // 1. Add raw parts split by delimiters
    cleanTarget.split(/[,;\/\n]/).forEach(p => {
        const trimmed = p.trim();
        if (trimmed) candidateParts.add(trimmed);
    });

    // 2. Check parenthetical text e.g. "sự cam đoan (bảo đảm)" -> check "sự cam đoan"
    const stripped = cleanTarget.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    if (stripped) {
        candidateParts.add(stripped);
        stripped.split(/[,;\/\n]/).forEach(p => {
            const trimmed = p.trim();
            if (trimmed) candidateParts.add(trimmed);
        });
    }

    // 3. Text extracted from inside parentheses -> check "bảo đảm"
    const parentheticalMatches = cleanTarget.match(/\(([^)]+)\)/g);
    if (parentheticalMatches) {
        parentheticalMatches.forEach(m => {
            const inner = m.replace(/[()]/g, '').trim();
            if (inner) {
                candidateParts.add(inner);
                inner.split(/[,;\/\n]/).forEach(p => {
                    const trimmed = p.trim();
                    if (trimmed) candidateParts.add(trimmed);
                });
            }
        });
    }

    for (const part of candidateParts) {
        if (part === cleanUser) return true;
        // Also allow matching if user typed "to agree" for "agree" or vice versa
        if (cleanUser.startsWith('to ') && part === cleanUser.slice(3).trim()) return true;
        if (part.startsWith('to ') && cleanUser === part.slice(3).trim()) return true;
    }

    return false;
}

function shuffleArray(array) {
    const arr = [...array];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function escapeJsString(str) {
    if (!str) return '';
    return String(str).replace(/'/g, "\\'").replace(/"/g, '\\"');
}

// ==========================================================================
// 8B. GEMINI AI ENGINE & PHRASE WRITING SHELL (PHASE 1)
// ==========================================================================

const GEMINI_API_KEY_STORAGE = 'vocabmaster_gemini_api_key';
const GEMINI_MODEL_STORAGE = 'vocabmaster_gemini_model';
const GEMINI_DEFAULT_MODEL = 'gemini-4-hydrogen';
const GEMINI_INTERACTIONS_ENDPOINT = 'https://generativelanguage.googleapis.com/v1/interactions';

const GEMINI_MODEL_LABELS = {
    'gemini-4-hydrogen': 'Gemini 4 Hydrogen',
    'gemini-3.8-flash': 'Gemini 3.8 Flash',
    'gemini-3.5-flash-lite': 'Gemini 3.5 Flash-Lite',
    'gemini-4-argon': 'Gemini 4 Argon'
};

// Automatic fallback priority when the chosen model returns 503/429/404
const GEMINI_FALLBACK_ORDER = [
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-4-argon'
];

// Models that do not support 'minimal' thinking level (lowest supported is 'low')
const GEMINI_MODELS_MIN_LOW = new Set([
    'gemini-4-hydrogen',
    'gemini-4-argon',
    'gemini-4-carbon',
    'gemini-4-neon',
    'gemini-3.8-flash'
]);

function normalizeGeminiModel(model) {
    if (model && GEMINI_MODEL_LABELS[model]) {
        return model;
    }
    return GEMINI_DEFAULT_MODEL;
}

function normalizeThinkingLevelForModel(model, thinkingLevel) {
    if (!thinkingLevel) return null;
    if (thinkingLevel === 'minimal' && GEMINI_MODELS_MIN_LOW.has(model)) {
        return 'low';
    }
    return thinkingLevel;
}

window.getGeminiSettings = function() {
    const apiKey = (localStorage.getItem(GEMINI_API_KEY_STORAGE) || '').trim();
    const model = normalizeGeminiModel(localStorage.getItem(GEMINI_MODEL_STORAGE));
    return {
        apiKey,
        model,
        modelLabel: GEMINI_MODEL_LABELS[model] || model,
        hasKey: apiKey.length > 0
    };
};

function saveGeminiSettings(apiKey, model) {
    const cleanKey = (apiKey || '').trim();
    const cleanModel = normalizeGeminiModel(model);
    if (cleanKey) {
        localStorage.setItem(GEMINI_API_KEY_STORAGE, cleanKey);
    } else {
        localStorage.removeItem(GEMINI_API_KEY_STORAGE);
    }
    localStorage.setItem(GEMINI_MODEL_STORAGE, cleanModel);
    updateAiStatusUI();
}

function clearGeminiSettings() {
    localStorage.removeItem(GEMINI_API_KEY_STORAGE);
    updateAiStatusUI();
}

function updateAiStatusUI(overrideState = null) {
    const { hasKey, modelLabel } = getGeminiSettings();
    const dotEl = document.getElementById('aiHeaderStatusDot');
    const btnEl = document.getElementById('aiSettingsHeaderBtn');
    const modalBadgeEl = document.getElementById('aiModalKeyBadge');

    if (dotEl) {
        dotEl.classList.remove('connected', 'unconfigured', 'testing');
        if (overrideState === 'testing') {
            dotEl.classList.add('testing');
        } else {
            dotEl.classList.add(hasKey ? 'connected' : 'unconfigured');
        }
    }

    if (btnEl) {
        btnEl.title = hasKey
            ? `AI Studio đang kết nối (${modelLabel}) • Bấm để cấu hình`
            : 'Chưa cài đặt Gemini API Key • Bấm để thiết lập';
    }

    if (modalBadgeEl) {
        modalBadgeEl.textContent = hasKey ? `Đã lưu (${modelLabel})` : 'Chưa có Key';
        modalBadgeEl.className = hasKey ? 'badge badge-success' : 'badge badge-info';
    }

    if (currentView === 'detail' && currentSetTab === 'phraseAI' && typeof renderPhraseAIBanner === 'function') {
        renderPhraseAIBanner();
    }
}

/**
 * Extracts trailing text output from a Gemini Interactions API response,
 * matching the official @google/genai SDK step traversal behavior.
 */
function extractInteractionOutputText(interactionResponse) {
    if (!interactionResponse || typeof interactionResponse !== 'object') {
        return '';
    }
    if (typeof interactionResponse.output_text === 'string' && interactionResponse.output_text) {
        return interactionResponse.output_text;
    }

    const steps = Array.isArray(interactionResponse.steps) ? interactionResponse.steps : [];
    const textParts = [];
    let collecting = false;

    outer: for (let i = steps.length - 1; i >= 0; i--) {
        const step = steps[i];
        if (!step) continue;
        if (step.type === 'user_input') {
            break;
        }
        if (step.type === 'thought') {
            continue;
        }
        if (step.type !== 'model_output') {
            if (collecting) break;
            continue;
        }
        const content = Array.isArray(step.content) ? step.content : [];
        for (let j = content.length - 1; j >= 0; j--) {
            const item = content[j];
            if (item && item.type === 'text') {
                collecting = true;
                textParts.push(item.text || '');
            } else if (collecting) {
                break outer;
            }
        }
    }

    if (textParts.length > 0) {
        return textParts.reverse().join('');
    }

    // Legacy fallback shape if outputs array is ever present
    if (Array.isArray(interactionResponse.outputs)) {
        const outParts = interactionResponse.outputs
            .filter(item => item && item.type === 'text' && item.text)
            .map(item => item.text);
        if (outParts.length > 0) {
            return outParts.join('');
        }
    }

    return '';
}

function formatGeminiErrorMessage(status, errorPayload, rawError, model = '') {
    const modelLabel = model ? (GEMINI_MODEL_LABELS[model] || model) : 'Google Gemini';
    if (rawError && rawError.name === 'AbortError') {
        return `Quá thời gian chờ phản hồi từ ${modelLabel}. Vui lòng kiểm tra mạng và thử lại.`;
    }

    const apiMsg = errorPayload?.error?.message || errorPayload?.message || '';
    if (status === 400) {
        if (apiMsg.toLowerCase().includes('api key')) {
            return 'API Key không hợp lệ. Vui lòng kiểm tra lại chuỗi khóa lấy từ Google AI Studio.';
        }
        return `Yêu cầu không hợp lệ (400): ${apiMsg || 'Kiểm tra lại cấu hình Model.'}`;
    }
    if (status === 401 || status === 403) {
        return 'API Key bị từ chối quyền truy cập (401/403). Key có thể đã bị thu hồi, sai hoặc bị giới hạn tên miền trên Google Cloud.';
    }
    if (status === 404) {
        return `Không tìm thấy mô hình ${modelLabel} hoặc endpoint (404). ${apiMsg || 'Hãy thử chuyển sang Gemini 3.8 Flash hoặc Gemini 3.5 Flash-Lite.'}`;
    }
    if (status === 429) {
        return `Đã vượt quá giới hạn lượt gọi / quota trên ${modelLabel} (429). Vui lòng đợi khoảng 30 giây hoặc đổi sang Gemini 3.5 Flash-Lite.`;
    }
    if (status >= 500) {
        const detail = apiMsg ? ` (${apiMsg})` : '';
        return `Máy chủ Google Gemini (${modelLabel}) đang quá tải (${status})${detail}. Vui lòng thử lại hoặc chuyển sang Gemini 3.5 Flash-Lite.`;
    }
    if (!status && rawError) {
        return 'Không thể kết nối tới máy chủ Google Gemini. Vui lòng kiểm tra kết nối Internet hoặc trình chặn quảng cáo.';
    }
    return apiMsg || `Lỗi kết nối AI (HTTP ${status || 'Unknown'}).`;
}

function sleepMs(ms) {
    if (!ms || ms <= 0) return Promise.resolve();
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function executeSingleGeminiAttempt({
    apiKey,
    model,
    input,
    systemInstruction,
    responseSchema,
    thinkingLevel,
    maxOutputTokens,
    timeoutMs
}) {
    const payload = {
        model,
        input,
        store: false
    };

    if (systemInstruction) {
        payload.system_instruction = systemInstruction;
    }

    if (responseSchema) {
        payload.response_format = {
            type: 'text',
            mime_type: 'application/json',
            schema: responseSchema
        };
    }

    const generationConfig = {};
    const resolvedThinking = normalizeThinkingLevelForModel(model, thinkingLevel);
    if (resolvedThinking) {
        generationConfig.thinking_level = resolvedThinking;
    }
    if (typeof maxOutputTokens === 'number' && maxOutputTokens > 0) {
        generationConfig.max_output_tokens = maxOutputTokens;
    }
    if (Object.keys(generationConfig).length > 0) {
        payload.generation_config = generationConfig;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const startTime = Date.now();

    try {
        const response = await fetch(GEMINI_INTERACTIONS_ENDPOINT, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': apiKey
            },
            body: JSON.stringify(payload),
            signal: controller.signal
        });

        const latencyMs = Date.now() - startTime;
        let data = null;
        try {
            data = await response.json();
        } catch (parseErr) {
            data = null;
        }

        if (!response.ok) {
            const err = new Error(formatGeminiErrorMessage(response.status, data, null, model));
            err.status = response.status;
            err.apiMsg = data?.error?.message || data?.message || '';
            err.model = model;
            err.isRetryable = (response.status === 408 || response.status === 429 || response.status >= 500);
            err.isFallbackable = (response.status === 404 || response.status === 429 || response.status >= 500);
            throw err;
        }

        const text = extractInteractionOutputText(data);
        let parsedJson = null;
        if (responseSchema && text) {
            try {
                parsedJson = JSON.parse(text);
            } catch (jsonErr) {
                parsedJson = null;
            }
        }

        return {
            text,
            parsedJson,
            raw: data,
            latencyMs,
            model
        };
    } catch (err) {
        if (err && err.name === 'AbortError') {
            const wrapped = new Error(formatGeminiErrorMessage(504, null, err, model));
            wrapped.status = 504;
            wrapped.model = model;
            wrapped.isRetryable = true;
            wrapped.isFallbackable = true;
            throw wrapped;
        }
        if (err instanceof TypeError) {
            const wrapped = new Error(formatGeminiErrorMessage(null, null, err, model));
            wrapped.status = 0;
            wrapped.model = model;
            wrapped.isRetryable = true;
            wrapped.isFallbackable = false;
            throw wrapped;
        }
        throw err;
    } finally {
        clearTimeout(timer);
    }
}

/**
 * Core browser client for Google Gemini Interactions API (v1) with transient retry + model fallback.
 */
async function callGeminiInteraction(options = {}) {
    const {
        input,
        systemInstruction = '',
        responseSchema = null,
        model = null,
        thinkingLevel = null,
        maxOutputTokens = null,
        apiKeyOverride = null,
        timeoutMs = 25000,
        maxRetries = 1,
        retryBaseDelayMs = 800,
        allowFallback = false,
        onStatusUpdate = null
    } = options;

    const settings = getGeminiSettings();
    const apiKey = (apiKeyOverride !== null ? apiKeyOverride : settings.apiKey).trim();
    const selectedModel = normalizeGeminiModel(model || settings.model);

    if (!apiKey) {
        throw new Error('Chưa cấu hình Gemini API Key. Hãy mở Cài đặt AI Studio để nhập khóa.');
    }
    if (!input) {
        throw new Error('Thiếu nội dung đầu vào gửi tới AI.');
    }

    let lastError = null;
    const primaryAttempts = Math.max(1, 1 + Math.max(0, Number(maxRetries) || 0));

    for (let attempt = 1; attempt <= primaryAttempts; attempt++) {
        try {
            const res = await executeSingleGeminiAttempt({
                apiKey,
                model: selectedModel,
                input,
                systemInstruction,
                responseSchema,
                thinkingLevel,
                maxOutputTokens,
                timeoutMs
            });
            return { ...res, fallbackFrom: null };
        } catch (err) {
            lastError = err;
            if (!err || !err.isRetryable || attempt >= primaryAttempts) {
                break;
            }
            const jitter = Math.floor(Math.random() * 250);
            const waitMs = Math.max(0, retryBaseDelayMs * attempt + jitter);
            if (typeof onStatusUpdate === 'function') {
                onStatusUpdate({
                    phase: 'retry',
                    model: selectedModel,
                    status: err.status || 0,
                    attempt: attempt + 1
                });
            }
            await sleepMs(waitMs);
        }
    }

    if (allowFallback && lastError && lastError.isFallbackable) {
        const fallbackCandidates = GEMINI_FALLBACK_ORDER.filter(m => m !== selectedModel);
        for (const fbModel of fallbackCandidates) {
            if (typeof onStatusUpdate === 'function') {
                onStatusUpdate({
                    phase: 'fallback',
                    fromModel: selectedModel,
                    toModel: fbModel,
                    status: lastError.status || 0
                });
            }
            try {
                const res = await executeSingleGeminiAttempt({
                    apiKey,
                    model: fbModel,
                    input,
                    systemInstruction,
                    responseSchema,
                    thinkingLevel,
                    maxOutputTokens,
                    timeoutMs
                });
                return { ...res, fallbackFrom: selectedModel };
            } catch (fbErr) {
                lastError = fbErr;
                if (!fbErr || !fbErr.isFallbackable) {
                    break;
                }
            }
        }
    }

    throw lastError;
}

window.callGeminiInteraction = callGeminiInteraction;
window.extractInteractionOutputText = extractInteractionOutputText;

// --- AI SETTINGS MODAL HANDLERS ---

function showAiTestResult(type, htmlContent) {
    const box = document.getElementById('aiTestResultBox');
    if (!box) return;
    box.style.display = 'block';
    box.className = `ai-test-result-box ${type}`;
    box.innerHTML = htmlContent;
}

window.openAiSettingsModal = function() {
    const { apiKey, model, hasKey } = getGeminiSettings();
    const keyInput = document.getElementById('geminiApiKeyInput');
    const modelSelect = document.getElementById('geminiModelSelect');
    const resultBox = document.getElementById('aiTestResultBox');
    const clearBtn = document.getElementById('btnClearAiKey');
    const visBtn = document.getElementById('btnToggleKeyVis');

    if (keyInput) {
        keyInput.value = apiKey;
        keyInput.type = 'password';
    }
    if (visBtn) visBtn.textContent = '👁️';
    if (modelSelect) modelSelect.value = model;
    if (resultBox) {
        resultBox.style.display = 'none';
        resultBox.innerHTML = '';
    }
    if (clearBtn) clearBtn.style.visibility = hasKey ? 'visible' : 'hidden';

    updateAiStatusUI();
    const modal = document.getElementById('aiSettingsModal');
    if (modal) modal.style.display = 'flex';
    if (keyInput) setTimeout(() => keyInput.focus(), 50);
};

window.closeAiSettingsModal = function() {
    const modal = document.getElementById('aiSettingsModal');
    if (modal) modal.style.display = 'none';
};

window.handleAiModalBackdropClick = function(event) {
    if (event && event.target && event.target.id === 'aiSettingsModal') {
        closeAiSettingsModal();
    }
};

window.toggleGeminiKeyVisibility = function() {
    const keyInput = document.getElementById('geminiApiKeyInput');
    const visBtn = document.getElementById('btnToggleKeyVis');
    if (!keyInput) return;
    const isHidden = keyInput.type === 'password';
    keyInput.type = isHidden ? 'text' : 'password';
    if (visBtn) visBtn.textContent = isHidden ? '🙈' : '👁️';
};

window.handleSaveAiSettings = function() {
    const keyInput = document.getElementById('geminiApiKeyInput');
    const modelSelect = document.getElementById('geminiModelSelect');
    const apiKey = keyInput ? keyInput.value.trim() : '';
    const model = modelSelect ? modelSelect.value : GEMINI_DEFAULT_MODEL;

    if (!apiKey) {
        showAiTestResult('error', '⚠️ Vui lòng nhập Gemini API Key trước khi lưu (hoặc bấm <strong>🗑️ Xóa Key</strong> nếu muốn gỡ bỏ).');
        if (keyInput) keyInput.focus();
        return;
    }

    if (apiKey.length < 20) {
        showAiTestResult('error', '⚠️ API Key có vẻ quá ngắn. Hãy kiểm tra lại chuỗi khóa bạn vừa sao chép từ Google AI Studio.');
        if (keyInput) keyInput.focus();
        return;
    }

    saveGeminiSettings(apiKey, model);
    closeAiSettingsModal();
    showToast(`✅ Đã lưu cài đặt AI (${GEMINI_MODEL_LABELS[normalizeGeminiModel(model)]})`);
};

window.handleClearAiKey = function() {
    if (!getGeminiSettings().hasKey && !(document.getElementById('geminiApiKeyInput')?.value.trim())) {
        return;
    }
    clearGeminiSettings();
    const keyInput = document.getElementById('geminiApiKeyInput');
    const clearBtn = document.getElementById('btnClearAiKey');
    const resultBox = document.getElementById('aiTestResultBox');
    if (keyInput) keyInput.value = '';
    if (clearBtn) clearBtn.style.visibility = 'hidden';
    if (resultBox) {
        showAiTestResult('loading', '🗑️ Đã gỡ API Key khỏi trình duyệt. Bạn có thể dán Key mới bất cứ lúc nào.');
    }
    showToast('🗑️ Đã xóa Gemini API Key khỏi trình duyệt.');
};

window.testGeminiConnection = async function() {
    const keyInput = document.getElementById('geminiApiKeyInput');
    const modelSelect = document.getElementById('geminiModelSelect');
    const testBtn = document.getElementById('btnTestAiConnection');

    const candidateKey = (keyInput ? keyInput.value.trim() : '') || getGeminiSettings().apiKey;
    const candidateModel = modelSelect ? modelSelect.value : GEMINI_DEFAULT_MODEL;
    const modelLabel = GEMINI_MODEL_LABELS[normalizeGeminiModel(candidateModel)] || candidateModel;

    if (!candidateKey) {
        showAiTestResult('error', '⚠️ Vui lòng dán Gemini API Key vào ô phía trên trước khi kiểm tra kết nối.');
        if (keyInput) keyInput.focus();
        return;
    }

    if (testBtn) {
        testBtn.disabled = true;
        testBtn.textContent = '⏳ Đang kiểm tra...';
    }
    updateAiStatusUI('testing');
    showAiTestResult('loading', `⏳ Đang kết nối tới <strong>${escapeHtml(modelLabel)}</strong> qua Gemini Interactions API...`);

    try {
        const res = await callGeminiInteraction({
            apiKeyOverride: candidateKey,
            model: candidateModel,
            input: 'Reply strictly with the word OK.',
            thinkingLevel: 'low',
            timeoutMs: 20000
        });

        const preview = res.text ? res.text.trim().slice(0, 40) : 'OK';
        showAiTestResult(
            'success',
            `✅ <strong>Kết nối thành công!</strong> • Model: <code>${escapeHtml(res.model)}</code> • Phản hồi: <code>${escapeHtml(preview)}</code> (${res.latencyMs}ms).<br><span style="opacity:0.9;">Hãy bấm <strong>💾 Lưu cài đặt</strong> để áp dụng ngay.</span>`
        );
    } catch (err) {
        const isCapacity = err && (err.status >= 500 || err.status === 429);
        const extraTip = isCapacity
            ? `<br><small style="opacity:0.9;">💡 Mẹo: Nếu ${escapeHtml(modelLabel)} đang cao điểm, hãy thử chọn <strong>Gemini 3.8 Flash</strong> hoặc <strong>Gemini 3.5 Flash-Lite</strong> ở danh sách trên (hoặc bấm Lưu — Phần 4 có tự động dự phòng khi gặp lỗi 503).</small>`
            : '';
        showAiTestResult('error', `❌ <strong>Kết nối thất bại:</strong> ${escapeHtml(err.message || 'Lỗi không xác định')}${extraTip}`);
    } finally {
        if (testBtn) {
            testBtn.disabled = false;
            testBtn.textContent = '⚡ Test kết nối';
        }
        updateAiStatusUI();
    }
};

// --- PHRASE & SENTENCE WRITING MODE UI SHELL ---

function getNormalizedWordPair(word) {
    if (!word) return { eng: '', pattern: '', vie: '', type: '', starred: false };
    const viRegex = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
    const rawEng = (word.eng || '').trim();
    const rawVie = (word.vie || '').trim();
    const isFlipped = viRegex.test(rawEng) && !viRegex.test(rawVie);
    return {
        eng: isFlipped ? rawVie : rawEng,
        pattern: (word.pattern || '').trim(),
        vie: isFlipped ? rawEng : rawVie,
        type: (word.type || '').trim(),
        starred: !!word.starred
    };
}

function getFilteredPhraseItems() {
    const set = getCurrentSet();
    if (!set || !Array.isArray(set.words)) return [];
    const normalized = set.words.map((w, idx) => ({
        wordIndex: idx,
        ...getNormalizedWordPair(w)
    })).filter(item => item.eng || item.vie);

    if (currentPhraseFilter === 'starred') {
        return normalized.filter(item => item.starred);
    }
    return normalized;
}

window.switchPhraseStage = function(stageName) {
    const validStages = ['part1', 'part2', 'part3', 'part4'];
    currentPhraseStage = validStages.includes(stageName) ? stageName : 'part1';

    validStages.forEach(st => {
        const cap = st.charAt(0).toUpperCase() + st.slice(1);
        const btn = document.getElementById(`phraseStageBtn${cap}`);
        if (btn) btn.classList.toggle('active', currentPhraseStage === st);
    });

    renderPhraseAIWorkspace();
    saveNavState();
};

window.setPhraseFilter = function(filter) {
    currentPhraseFilter = filter === 'starred' ? 'starred' : 'all';
    renderPhraseAISection();
    saveNavState();
};

function renderPhraseAIBanner() {
    const bannerEl = document.getElementById('phraseAiBanner');
    if (!bannerEl) return;

    const set = getCurrentSet();
    const words = set && Array.isArray(set.words) ? set.words : [];
    const allCount = words.length;
    const starredCount = words.filter(w => w.starred).length;
    const { hasKey, modelLabel } = getGeminiSettings();

    const filterControls = `
        <div class="study-filter-group" title="Chọn nguồn cụm từ luyện tập">
            <button class="filter-chip ${currentPhraseFilter === 'all' ? 'active' : ''}" onclick="setPhraseFilter('all')">
                <span>Tất cả</span>
                <span class="chip-count">${allCount}</span>
            </button>
            <button class="filter-chip ${currentPhraseFilter === 'starred' ? 'active' : ''}" onclick="setPhraseFilter('starred')" title="Chỉ luyện các từ đánh dấu ⭐">
                <span>⭐ Cần ôn</span>
                <span class="chip-count">${starredCount}</span>
            </button>
        </div>
    `;

    if (hasKey) {
        bannerEl.className = 'phrase-ai-banner ready-banner';
        bannerEl.innerHTML = `
            <div class="phrase-banner-left">
                <div class="phrase-banner-icon">✨</div>
                <div>
                    <div class="phrase-banner-title">AI Studio đã sẵn sàng (${escapeHtml(modelLabel)})</div>
                    <div class="phrase-banner-sub">Kết nối trực tiếp Gemini API để sinh câu ngữ cảnh &amp; chấm ngữ pháp tức thì.</div>
                </div>
            </div>
            <div class="phrase-banner-actions">
                ${filterControls}
                <button class="btn btn-outline btn-sm" onclick="openAiSettingsModal()">⚙️ Đổi cấu hình AI</button>
            </div>
        `;
    } else {
        bannerEl.className = 'phrase-ai-banner warning-banner';
        bannerEl.innerHTML = `
            <div class="phrase-banner-left">
                <div class="phrase-banner-icon">🔑</div>
                <div>
                    <div class="phrase-banner-title">Chưa cấu hình Gemini API Key</div>
                    <div class="phrase-banner-sub">Thêm khóa miễn phí để AI sinh bài tập cho <strong>Phần 2, 3</strong> và chấm câu ở <strong>Phần 2, 3, 4</strong>. (Phần 1 vẫn chạy offline bình thường).</div>
                </div>
            </div>
            <div class="phrase-banner-actions">
                ${filterControls}
                <button class="btn btn-primary btn-sm" onclick="openAiSettingsModal()">🔑 Nhập API Key ngay</button>
            </div>
        `;
    }
}

// ==========================================================================
// PHASE 2: PART 1 (COLLOCATION REFLEX) & PART 4 (AI SENTENCE WRITING)
// ==========================================================================

let part1State = {
    contextKey: '',
    mode: 'random', // 'random' | 'single' | 'multi' | 'full'
    showFirstLetterHint: true,
    deck: [],
    currentIndex: 0,
    userInput: '',
    status: 'idle', // 'idle' | 'correct' | 'wrong' | 'revealed'
    correctCount: 0,
    wrongCount: 0,
    streak: 0,
    bestStreak: 0,
    answeredMap: {}, // { [deckIdx]: 'correct' | 'wrong' }
    wrongItems: [],
    isCompleted: false
};

let phraseCatalogState = {
    collapsed: false,
    filter: 'all', // 'all' | 'todo' | 'done' | 'wrong'
    query: ''
};

let part4State = {
    contextKey: '',
    currentIndex: 0,
    draftText: '',
    isGrading: false,
    error: null,
    errorStatus: null,
    lastGradedAt: 0
};

const PART4_GRADING_SCHEMA = {
    type: 'object',
    properties: {
        score: { type: 'number', description: 'Overall score from 0 to 5 (e.g. 3.5, 4, 4.5, 5)' },
        toeic_band: { type: 'string', description: 'Estimated TOEIC Writing score range, e.g. 150-170' },
        verdict: { type: 'string', description: 'Short Vietnamese rating: Xuất sắc, Tốt, Khá, Cần sửa, or Chưa đạt' },
        used_target_phrase: { type: 'boolean', description: 'True if sentence properly uses the target phrase or a valid tense/inflection of it' },
        criteria: {
            type: 'object',
            properties: {
                grammar: { type: 'number', description: 'Grammar accuracy 0-5' },
                vocabulary: { type: 'number', description: 'Vocabulary & collocation choice 0-5' },
                naturalness: { type: 'number', description: 'Native phrasing & tone 0-5' },
                coherence: { type: 'number', description: 'Meaningful context & clarity 0-5' }
            },
            required: ['grammar', 'vocabulary', 'naturalness', 'coherence']
        },
        corrected_sentence: { type: 'string', description: 'Minimally corrected version preserving the learner sentence idea' },
        native_suggestions: {
            type: 'array',
            items: { type: 'string' },
            description: '1 to 2 natural TOEIC/native-level alternative rephrases'
        },
        error_notes: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    wrong: { type: 'string' },
                    fix: { type: 'string' },
                    reason: { type: 'string' }
                },
                required: ['wrong', 'fix', 'reason']
            }
        },
        overall_explanation_vi: { type: 'string', description: 'Detailed, encouraging Vietnamese explanation' }
    },
    required: ['score', 'toeic_band', 'verdict', 'used_target_phrase', 'criteria', 'corrected_sentence', 'native_suggestions', 'error_notes', 'overall_explanation_vi']
};

const PHRASE_AI_STORE_KEY = 'vocabmaster_phrase_ai_store_v1';
const PHRASE_AI_BATCH_SIZE = 7;

let part2State = {
    contextKey: '',
    deck: [],
    currentIndex: 0,
    userInput: '',
    status: 'idle', // 'idle' | 'correct' | 'wrong' | 'revealed'
    isCheckingAi: false,
    isGenerating: false,
    genProgressText: '',
    genDone: 0,
    genTotal: 0,
    error: null,
    errorStatus: null,
    shuffled: false,
    showViTranslation: true,
    showTargetHint: false
};

let part3State = {
    contextKey: '',
    currentIndex: 0,
    draftText: '',
    showReference: false,
    isGrading: false,
    isGenerating: false,
    genProgressText: '',
    genDone: 0,
    genTotal: 0,
    error: null,
    errorStatus: null
};

const PART2_BATCH_SCHEMA = {
    type: 'object',
    properties: {
        items: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    eng: { type: 'string', description: 'Exact input target phrase echoed back for alignment' },
                    sentenceBefore: { type: 'string', description: 'Text appearing BEFORE the single blank (empty string if blank begins sentence)' },
                    sentenceAfter: { type: 'string', description: 'Text appearing AFTER the single blank (empty string if blank ends sentence)' },
                    expectedAnswer: { type: 'string', description: 'Exact word(s) filling the blank cleanly (properly inflected for context, no brackets)' },
                    acceptableAnswers: {
                        type: 'array',
                        items: { type: 'string' },
                        description: 'Valid lowercase/case/minor variants for instant offline checking'
                    },
                    sentenceVi: { type: 'string', description: 'Natural complete Vietnamese translation of the full English sentence' },
                    grammarHint: { type: 'string', description: 'Concise Vietnamese explanation of tense, verb form, or collocation grammar' }
                },
                required: ['eng', 'sentenceBefore', 'sentenceAfter', 'expectedAnswer', 'acceptableAnswers', 'sentenceVi', 'grammarHint']
            }
        }
    },
    required: ['items']
};

const PART2_CHECK_SCHEMA = {
    type: 'object',
    properties: {
        is_correct: { type: 'boolean', description: 'True if the learner answer fits the blank grammatically, idiomatically, and matches the target phrase meaning' },
        ...PART4_GRADING_SCHEMA.properties
    },
    required: ['is_correct', ...PART4_GRADING_SCHEMA.required]
};

const PART3_BATCH_SCHEMA = {
    type: 'object',
    properties: {
        items: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    eng: { type: 'string', description: 'Exact input target phrase echoed back for alignment' },
                    promptVi: { type: 'string', description: 'Natural Vietnamese workplace/TOEIC sentence to translate into English using the target phrase' },
                    targetTags: {
                        type: 'array',
                        items: { type: 'string' },
                        description: '2 to 4 hint chips: must include target English phrase plus 1-2 supporting English keywords'
                    },
                    referenceEn: { type: 'string', description: 'Natural native/TOEIC-grade English translation of promptVi using the target phrase' },
                    grammarFocus: { type: 'string', description: 'Short 1-line Vietnamese note about the collocation structure or grammar pattern' }
                },
                required: ['eng', 'promptVi', 'targetTags', 'referenceEn', 'grammarFocus']
            }
        }
    },
    required: ['items']
};

// ==========================================================================
// SHARED PHRASE AI CACHE & BATCH GENERATOR (PART 2 & PART 3)
// ==========================================================================

function getPhraseAiScopeKey(index = currentSetIndex) {
    if (index === 'starred_phrase_hub') return 'starred_phrase_hub';
    if (index === 'starred_hub') return 'starred_hub';
    const set = appData[index];
    if (set) return getSafeSetKey(set, index);
    return `set_${index}`;
}

function createEmptyPhraseAiStageBucket() {
    return { exercises: {}, attempts: {}, clearedAt: 0, attemptsClearedAt: 0 };
}

function loadPhraseAiStore() {
    try {
        const raw = localStorage.getItem(PHRASE_AI_STORE_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        if (parsed && typeof parsed === 'object' && parsed.sets && typeof parsed.sets === 'object') {
            return {
                updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
                sets: parsed.sets
            };
        }
    } catch (e) {
        console.warn('Could not load Phrase AI store:', e);
    }
    return { updatedAt: 0, sets: {} };
}

function hasPhraseAiStoreData(store) {
    if (!store || !store.sets || typeof store.sets !== 'object') return false;
    return Object.values(store.sets).some(scope => {
        if (!scope || typeof scope !== 'object') return false;
        return ['part2', 'part3'].some(st => {
            const b = scope[st];
            if (!b || typeof b !== 'object') return false;
            return Object.keys(b.exercises || {}).length > 0 ||
                   Object.keys(b.attempts || {}).length > 0 ||
                   (b.clearedAt || 0) > 0 ||
                   (b.attemptsClearedAt || 0) > 0;
        });
    });
}

function savePhraseAiStore(store, triggerSync = true) {
    const cleanStore = {
        updatedAt: typeof store?.updatedAt === 'number' ? store.updatedAt : Date.now(),
        sets: (store && store.sets && typeof store.sets === 'object') ? store.sets : {}
    };
    try {
        localStorage.setItem(PHRASE_AI_STORE_KEY, JSON.stringify(cleanStore));
    } catch (e) {
        console.warn('Could not save Phrase AI store:', e);
    }
    if (triggerSync && typeof triggerCloudSync === 'function') {
        triggerCloudSync();
    }
}

function getPhraseAiStageBucket(store, scopeKey, stageKey, create = false) {
    if (!store.sets || typeof store.sets !== 'object') store.sets = {};
    if (!store.sets[scopeKey] && create) {
        store.sets[scopeKey] = {
            part2: createEmptyPhraseAiStageBucket(),
            part3: createEmptyPhraseAiStageBucket()
        };
    }
    const scope = store.sets[scopeKey];
    if (!scope) return null;
    if (!scope[stageKey] && create) {
        scope[stageKey] = createEmptyPhraseAiStageBucket();
    }
    const bucket = scope[stageKey];
    if (!bucket) return null;
    if (!bucket.exercises || typeof bucket.exercises !== 'object') bucket.exercises = {};
    if (!bucket.attempts || typeof bucket.attempts !== 'object') bucket.attempts = {};
    return bucket;
}

function getPhraseAiCachedExercise(index, stageKey, phraseEng) {
    const key = normalizePhraseInput(phraseEng);
    if (!key) return null;
    const store = loadPhraseAiStore();
    const scopeKey = getPhraseAiScopeKey(index);
    const bucket = getPhraseAiStageBucket(store, scopeKey, stageKey, false);
    if (bucket && bucket.exercises[key]) {
        return bucket.exercises[key];
    }
    // In Starred Hub, seamlessly reuse exercises already generated in original phrase sets
    if (index === 'starred_phrase_hub') {
        for (const [otherKey, otherScope] of Object.entries(store.sets || {})) {
            if (otherKey === scopeKey || !otherScope || !otherScope[stageKey]) continue;
            const candidate = otherScope[stageKey].exercises?.[key];
            if (candidate) return candidate;
        }
    }
    return null;
}

function savePhraseAiBatchExercises(index, stageKey, entries) {
    if (!Array.isArray(entries) || entries.length === 0) return;
    const store = loadPhraseAiStore();
    const scopeKey = getPhraseAiScopeKey(index);
    const bucket = getPhraseAiStageBucket(store, scopeKey, stageKey, true);
    const now = Date.now();
    entries.forEach(entry => {
        const key = normalizePhraseInput(entry?.eng);
        if (!key) return;
        bucket.exercises[key] = { ...entry, updatedAt: now };
    });
    store.updatedAt = now;
    savePhraseAiStore(store, true);
}

function prunePhraseAiObsoleteExercises(index, stageKey, validItems) {
    const store = loadPhraseAiStore();
    const scopeKey = getPhraseAiScopeKey(index);
    const bucket = getPhraseAiStageBucket(store, scopeKey, stageKey, false);
    if (!bucket) return;
    const validSet = new Set((validItems || []).map(it => normalizePhraseInput(it.eng)).filter(Boolean));
    let changed = false;
    Object.keys(bucket.exercises || {}).forEach(k => {
        if (!validSet.has(k)) {
            delete bucket.exercises[k];
            changed = true;
        }
    });
    if (changed) {
        store.updatedAt = Date.now();
        savePhraseAiStore(store, true);
    }
}

function getPhraseAiAttempt(index, stageKey, phraseEng) {
    const key = normalizePhraseInput(phraseEng);
    if (!key) return null;
    const store = loadPhraseAiStore();
    const scopeKey = getPhraseAiScopeKey(index);
    const bucket = getPhraseAiStageBucket(store, scopeKey, stageKey, false);
    return bucket?.attempts?.[key] || null;
}

function savePhraseAiAttempt(index, stageKey, phraseEng, attemptEntry) {
    const key = normalizePhraseInput(phraseEng);
    if (!key) return;
    const store = loadPhraseAiStore();
    const scopeKey = getPhraseAiScopeKey(index);
    const bucket = getPhraseAiStageBucket(store, scopeKey, stageKey, true);
    const now = Date.now();
    bucket.attempts[key] = { ...attemptEntry, updatedAt: now };
    store.updatedAt = now;
    savePhraseAiStore(store, true);
}

function clearPhraseAiAttempts(index, stageKey) {
    const store = loadPhraseAiStore();
    const scopeKey = getPhraseAiScopeKey(index);
    const bucket = getPhraseAiStageBucket(store, scopeKey, stageKey, true);
    const now = Date.now();
    bucket.attempts = {};
    bucket.attemptsClearedAt = now;
    store.updatedAt = now;
    savePhraseAiStore(store, true);
}

function getPhraseAiCoverageStats(index, stageKey, items) {
    const list = Array.isArray(items) ? items : [];
    const cachedItems = [];
    const missingItems = [];
    list.forEach(item => {
        const ex = getPhraseAiCachedExercise(index, stageKey, item.eng);
        if (ex) cachedItems.push(item);
        else missingItems.push(item);
    });
    return {
        total: list.length,
        cachedCount: cachedItems.length,
        cachedItems,
        missingItems
    };
}

function mergeTimestampedEntryMap(localMap, cloudMap, minTimestamp = 0) {
    const merged = {};
    let changed = false;
    const keys = new Set([...Object.keys(localMap || {}), ...Object.keys(cloudMap || {})]);
    keys.forEach(k => {
        const lv = localMap?.[k];
        const cv = cloudMap?.[k];
        const lTime = lv?.updatedAt || 0;
        const cTime = cv?.updatedAt || 0;
        if (cv && cTime >= minTimestamp && (!lv || cTime > lTime)) {
            merged[k] = cv;
            changed = true;
        } else if (lv && lTime >= minTimestamp) {
            merged[k] = lv;
        } else if (lv && lTime < minTimestamp) {
            changed = true;
        }
    });
    return { merged, changed };
}

function mergeCloudPhraseAiStore(cloudStore) {
    if (!cloudStore || !cloudStore.sets || typeof cloudStore.sets !== 'object') return false;
    const localStore = loadPhraseAiStore();
    let anyChanged = false;

    Object.entries(cloudStore.sets).forEach(([scopeKey, cloudScope]) => {
        if (!cloudScope || typeof cloudScope !== 'object') return;
        ['part2', 'part3'].forEach(stageKey => {
            const cBucket = cloudScope[stageKey];
            if (!cBucket || typeof cBucket !== 'object') return;
            const lBucket = getPhraseAiStageBucket(localStore, scopeKey, stageKey, true);

            const maxExClear = Math.max(lBucket.clearedAt || 0, cBucket.clearedAt || 0);
            if ((cBucket.clearedAt || 0) > (lBucket.clearedAt || 0)) {
                lBucket.clearedAt = cBucket.clearedAt;
                anyChanged = true;
            }
            const exRes = mergeTimestampedEntryMap(lBucket.exercises, cBucket.exercises, maxExClear);
            lBucket.exercises = exRes.merged;
            if (exRes.changed) anyChanged = true;

            const maxAttClear = Math.max(lBucket.attemptsClearedAt || 0, cBucket.attemptsClearedAt || 0);
            if ((cBucket.attemptsClearedAt || 0) > (lBucket.attemptsClearedAt || 0)) {
                lBucket.attemptsClearedAt = cBucket.attemptsClearedAt;
                anyChanged = true;
            }
            const attRes = mergeTimestampedEntryMap(lBucket.attempts, cBucket.attempts, maxAttClear);
            lBucket.attempts = attRes.merged;
            if (attRes.changed) anyChanged = true;
        });
    });

    if (anyChanged) {
        localStore.updatedAt = Math.max(localStore.updatedAt || 0, cloudStore.updatedAt || 0, Date.now());
        savePhraseAiStore(localStore, false);
        if ((currentPhraseStage === 'part2' || currentPhraseStage === 'part3') &&
            document.getElementById('setPhraseAISection')?.classList?.contains('active')) {
            renderPhraseAIWorkspace();
        }
    }
    return anyChanged;
}

function sanitizePart2GeneratedEntry(batchItem, rawEntry, modelId) {
    const stripBlanks = (s) => String(s || '').replace(/_{2,}/g, ' ').replace(/\s+/g, ' ').trim();
    const expected = stripBlanks(rawEntry?.expectedAnswer || batchItem.eng);
    const before = stripBlanks(rawEntry?.sentenceBefore || '');
    const after = stripBlanks(rawEntry?.sentenceAfter || '');
    const rawAcceptable = Array.isArray(rawEntry?.acceptableAnswers) ? rawEntry.acceptableAnswers : [];
    const acceptSet = new Set();
    [expected, expected.toLowerCase(), batchItem.eng, ...rawAcceptable].forEach(cand => {
        const norm = normalizePhraseInput(cand);
        if (norm) acceptSet.add(norm);
    });

    return {
        eng: batchItem.eng,
        vie: batchItem.vie || '',
        pattern: batchItem.pattern || '',
        sentenceBefore: before,
        sentenceAfter: after,
        expectedAnswer: expected || batchItem.eng,
        acceptableAnswers: Array.from(acceptSet),
        sentenceVi: String(rawEntry?.sentenceVi || batchItem.vie || '').trim(),
        grammarHint: String(rawEntry?.grammarHint || '').trim(),
        model: modelId || null
    };
}

function sanitizePart3GeneratedEntry(batchItem, rawEntry, modelId) {
    const rawTags = Array.isArray(rawEntry?.targetTags) ? rawEntry.targetTags : [];
    const seen = new Set();
    const mergedTags = [];
    const pushTag = (tag) => {
        const clean = String(tag || '').trim();
        if (!clean) return;
        const norm = clean.toLowerCase();
        if (seen.has(norm)) return;
        seen.add(norm);
        mergedTags.push(clean);
    };
    pushTag(batchItem.eng);
    if (batchItem.pattern) pushTag(batchItem.pattern);
    rawTags.forEach(pushTag);

    return {
        eng: batchItem.eng,
        vie: batchItem.vie || '',
        pattern: batchItem.pattern || '',
        promptVi: String(rawEntry?.promptVi || batchItem.vie || '').trim(),
        targetTags: mergedTags.slice(0, 5),
        referenceEn: String(rawEntry?.referenceEn || '').trim(),
        grammarFocus: String(rawEntry?.grammarFocus || '').trim(),
        model: modelId || null
    };
}

function matchBatchGeneratedItems(batchItems, generatedItems) {
    const list = Array.isArray(generatedItems) ? generatedItems : [];
    const byNorm = new Map();
    list.forEach(item => {
        const k = normalizePhraseInput(item?.eng);
        if (k && !byNorm.has(k)) byNorm.set(k, item);
    });

    return batchItems.map((batchItem, idx) => {
        const k = normalizePhraseInput(batchItem.eng);
        if (byNorm.has(k)) return byNorm.get(k);
        if (list.length === batchItems.length && list[idx]) return list[idx];
        return null;
    });
}

window.generatePhraseStageExercises = async function(stageKey, mode = 'missing', singleIndex = null) {
    const isPart2 = stageKey === 'part2';
    const state = isPart2 ? part2State : part3State;
    if (state.isGenerating) return;

    const items = getFilteredPhraseItems();
    if (items.length === 0) {
        showToast('📭 Bộ này chưa có cụm từ nào để AI tạo bài tập.');
        return;
    }

    const { hasKey } = getGeminiSettings();
    if (!hasKey) {
        showToast('🔑 Vui lòng nhập Gemini API Key để AI tạo bộ đề & lưu Cache!');
        openAiSettingsModal();
        return;
    }

    let targetItems = [];
    if (singleIndex !== null && singleIndex >= 0 && singleIndex < items.length) {
        targetItems = [items[singleIndex]];
    } else if (mode === 'all') {
        targetItems = items.slice();
    } else {
        const stats = getPhraseAiCoverageStats(currentSetIndex, stageKey, items);
        targetItems = stats.missingItems;
        if (targetItems.length === 0) {
            showToast(`✅ Toàn bộ ${items.length} cụm từ đều đã có Cache sẵn!`);
            return;
        }
    }

    const chunks = [];
    for (let i = 0; i < targetItems.length; i += PHRASE_AI_BATCH_SIZE) {
        chunks.push(targetItems.slice(i, i + PHRASE_AI_BATCH_SIZE));
    }

    state.isGenerating = true;
    state.error = null;
    state.errorStatus = null;
    state.genTotal = targetItems.length;
    state.genDone = 0;
    state.genProgressText = `Đang chuẩn bị gửi ${chunks.length} đợt (${targetItems.length} cụm từ)...`;
    renderPhraseAIWorkspace();

    const sysInst = isPart2
        ? `You are a TOEIC & business English curriculum author for Vietnamese learners.
Generate 1 realistic contextual fill-in-the-blank sentence for EACH target phrase in the input list.
Rules:
1. Respond strictly in JSON matching the schema and echo each phrase's exact "eng" value so it matches the input list cleanly.
2. Each sentence must have ONE single blank represented cleanly by splitting into "sentenceBefore", "expectedAnswer", and "sentenceAfter" (do NOT put "____" inside sentenceBefore/sentenceAfter).
3. Inflect verbs/tenses naturally for context in "expectedAnswer", and include valid case/punctuation equivalents in "acceptableAnswers".
4. If a phrase contains placeholder markers like "[N]", "[V]", or "[Ving]", replace the placeholder with a natural concrete English word inside the sentence (never output bracket placeholders in the sentence!) and reflect that exact concrete noun in "sentenceVi".
5. Write "sentenceVi" and "grammarHint" in clear, natural Vietnamese.`
        : `You are a TOEIC & business English translation coach for Vietnamese learners.
Generate 1 practical Vietnamese translation prompt for EACH target phrase in the input list.
Rules:
1. Respond strictly in JSON matching the schema and echo each phrase's exact "eng" value.
2. "promptVi" must be natural Vietnamese (workplace email, meeting, report, customer service, or everyday TOEIC scenario) whose natural English translation uses the target phrase and its grammatical pattern (if specified). Do NOT include English target words inside "promptVi".
3. "targetTags" must include 2 to 4 hint chips: start with the exact target English phrase, optional pattern note, and 1-2 helpful supporting English keywords so learners don't get stuck on secondary nouns.
4. "referenceEn" must be an accurate, natural TOEIC/native-grade English translation of "promptVi".
5. Write "grammarFocus" concisely in Vietnamese.`;

    let totalSaved = 0;
    let lastModelUsed = null;
    let lastFallbackFrom = null;

    try {
        for (let b = 0; b < chunks.length; b++) {
            const batch = chunks[b];
            state.genProgressText = `Đang tạo đợt ${b + 1}/${chunks.length} (đã xong ${totalSaved}/${targetItems.length} cụm)...`;
            const subEl = document.getElementById('phraseBatchProgressSubtext');
            if (subEl) subEl.textContent = state.genProgressText;

            const phraseLines = batch.map((it, idx) => {
                const pat = it.pattern ? ` | pattern: "${it.pattern}"` : '';
                const typ = it.type ? ` (${it.type})` : '';
                return `${idx + 1}. eng: "${it.eng}"${typ}${pat} | vie: "${it.vie || ''}"`;
            }).join('\n');

            const userPrompt = isPart2
                ? `Generate contextual cloze exercises for these ${batch.length} English phrases:\n${phraseLines}`
                : `Generate Vietnamese-to-English sentence translation prompts for these ${batch.length} English phrases:\n${phraseLines}`;

            const res = await callGeminiInteraction({
                input: userPrompt,
                systemInstruction: sysInst,
                responseSchema: isPart2 ? PART2_BATCH_SCHEMA : PART3_BATCH_SCHEMA,
                thinkingLevel: 'low',
                timeoutMs: 38000,
                maxRetries: 1,
                allowFallback: true,
                onStatusUpdate: (info) => {
                    const el = document.getElementById('phraseBatchProgressSubtext');
                    if (!el || !info) return;
                    if (info.phase === 'retry') {
                        const mLabel = GEMINI_MODEL_LABELS[info.model] || info.model;
                        el.textContent = `⏳ Đợt ${b + 1}/${chunks.length}: ${mLabel} đang bận, tự động thử lại lần ${info.attempt}...`;
                    } else if (info.phase === 'fallback') {
                        const fromLabel = GEMINI_MODEL_LABELS[info.fromModel] || info.fromModel;
                        const toLabel = GEMINI_MODEL_LABELS[info.toModel] || info.toModel;
                        el.textContent = `⚡ Đợt ${b + 1}/${chunks.length}: ${fromLabel} quá tải — tự động chuyển sang ${toLabel}...`;
                    }
                }
            });

            const parsed = res.parsedJson || safeParseAiJson(res.text);
            if (!parsed || !Array.isArray(parsed.items)) {
                throw new Error(`AI trả về dữ liệu đợt ${b + 1} chưa hợp lệ. Vui lòng thử lại.`);
            }

            const matched = matchBatchGeneratedItems(batch, parsed.items);
            const entries = [];
            batch.forEach((bItem, idx) => {
                const rawGen = matched[idx];
                if (!rawGen) return;
                entries.push(
                    isPart2
                        ? sanitizePart2GeneratedEntry(bItem, rawGen, res.model)
                        : sanitizePart3GeneratedEntry(bItem, rawGen, res.model)
                );
            });

            if (entries.length > 0) {
                savePhraseAiBatchExercises(currentSetIndex, stageKey, entries);
                totalSaved += entries.length;
                state.genDone = totalSaved;
            }
            lastModelUsed = res.model;
            lastFallbackFrom = res.fallbackFrom || lastFallbackFrom;
        }

        if (mode === 'all') {
            prunePhraseAiObsoleteExercises(currentSetIndex, stageKey, items);
            clearPhraseAiAttempts(currentSetIndex, stageKey);
        }

        state.isGenerating = false;
        state.genProgressText = '';

        if (isPart2) {
            buildPart2Deck(items, true);
        } else {
            ensurePart3Session(items, true);
        }
        renderPhraseAIWorkspace();

        const extraNote = (lastFallbackFrom && lastModelUsed && lastFallbackFrom !== lastModelUsed)
            ? ` (tự chuyển sang ${GEMINI_MODEL_LABELS[lastModelUsed] || lastModelUsed})`
            : '';
        showToast(`🎉 Đã tạo & lưu Cache ${totalSaved}/${targetItems.length} bài tập ${isPart2 ? 'Phần 2' : 'Phần 3'}${extraNote}!`);
    } catch (err) {
        state.isGenerating = false;
        state.genProgressText = '';
        state.error = err.message || 'Lỗi khi gọi Gemini API tạo bộ đề.';
        state.errorStatus = err.status || null;
        if (isPart2 && totalSaved > 0) buildPart2Deck(items, false);
        renderPhraseAIWorkspace();
        if (totalSaved > 0) {
            showToast(`⚠️ Đã lưu được ${totalSaved} cụm trước khi gián đoạn — bạn có thể bấm tiếp tục sinh phần còn lại.`);
        }
    }
};

function renderAiErrorPanelHtml({ error, errorStatus, retryOnClick, retryLabel, switchFnName }) {
    const { model: curModel } = getGeminiSettings();
    const isCapacityErr = errorStatus === 503 || errorStatus === 429 ||
        /quá tải|overloaded|unavailable|503|429/i.test(error || '');
    const showAltFlashBtn = isCapacityErr && curModel !== 'gemini-3.8-flash';
    const showLiteBtn = isCapacityErr && curModel !== 'gemini-3.5-flash-lite';
    const safeSwitch = switchFnName || 'switchPhraseModelAndRetry';

    return `
        <div class="ai-error-box">
            <strong style="display:block; margin-bottom:6px;">⚠️ Không thể kết nối Gemini AI lúc này</strong>
            <div style="font-size: 13px; line-height: 1.5; margin-bottom: 12px;">${escapeHtml(error || '')}</div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
                <button type="button" class="btn btn-secondary btn-sm" onclick="openAiSettingsModal()">🔑 Kiểm tra API Key / Model</button>
                <button type="button" class="btn btn-primary btn-sm" onclick="${retryOnClick}">🔄 ${escapeHtml(retryLabel || 'Thử lại ngay')}</button>
                ${showAltFlashBtn ? `<button type="button" class="btn btn-outline btn-sm" onclick="${safeSwitch}('gemini-3.8-flash')">⚡ Đổi sang Gemini 3.8 Flash &amp; Thử lại</button>` : ''}
                ${showLiteBtn ? `<button type="button" class="btn btn-outline btn-sm" onclick="${safeSwitch}('gemini-3.5-flash-lite')">⚡ Đổi sang Gemini 3.5 Flash-Lite &amp; Thử lại</button>` : ''}
            </div>
        </div>
    `;
}

function renderPhraseAiBatchSetupCardHtml(stageKey, items, stats, state) {
    const isPart2 = stageKey === 'part2';
    const stageTitle = isPart2
        ? 'Phần 2: Điền Cụm Từ Vào Ngữ Cảnh (Contextual Cloze Test)'
        : 'Phần 3: Luyện Dịch & Viết Câu Hoàn Chỉnh (Sentence Translation)';
    const stageBadge = isPart2
        ? 'AI sinh câu ngữ cảnh • Lưu Cache'
        : 'AI sinh câu tiếng Việt • Chấm chuẩn TOEIC';
    const stageDesc = isPart2
        ? 'AI sẽ viết sẵn các câu công sở/TOEIC tự nhiên chứa từng cụm từ với 1 chỗ trống để bạn luyện chia thì và điền ngữ cảnh. Dữ liệu được <strong>lưu Cache (Local &amp; Cloud Sync)</strong> — luyện lại không tốn API!'
        : 'AI sẽ tạo sẵn câu tiếng Việt tự nhiên kèm thẻ gợi ý từ khóa &amp; cấu trúc cho từng cụm từ. Dữ liệu được <strong>lưu Cache lâu dài</strong> để bạn luyện dịch nhiều lần với Đậu TOEIC AI Grader.';

    const { hasKey, modelLabel } = getGeminiSettings();
    const isHub = isVirtualHubIndex(currentSetIndex);
    const pct = state.genTotal > 0 ? Math.min(100, Math.round((state.genDone / state.genTotal) * 100)) : 0;

    if (state.isGenerating) {
        return `
            <div class="ai-loading-card phase3-gen-loading-card">
                <div class="ai-spinner"></div>
                <strong style="font-size: 16px; color: var(--text-main);">⏳ AI đang tạo bộ câu hỏi ${isPart2 ? 'Phần 2' : 'Phần 3'} &amp; lưu Cache...</strong>
                <div id="phraseBatchProgressSubtext" style="font-size: 13px; color: var(--text-muted); margin-top: 4px;">
                    ${escapeHtml(state.genProgressText || 'Đang kết nối Gemini AI...')}
                </div>
                <div class="phase3-progress-track">
                    <div class="phase3-progress-fill" style="width: ${pct}%"></div>
                </div>
                <div style="font-size: 12px; color: var(--text-muted);">
                    Đã lưu an toàn: <strong>${state.genDone} / ${state.genTotal}</strong> cụm (${PHRASE_AI_BATCH_SIZE} cụm mỗi đợt • tự động giữ kết quả từng đợt).
                </div>
            </div>
        `;
    }

    const errHtml = state.error ? renderAiErrorPanelHtml({
        error: state.error,
        errorStatus: state.errorStatus,
        retryOnClick: `generatePhraseStageExercises('${stageKey}', 'missing')`,
        retryLabel: 'Thử sinh tiếp phần còn thiếu',
        switchFnName: isPart2 ? 'switchPart2GenModelAndRetry' : 'switchPart3GenModelAndRetry'
    }) : '';

    return `
        <div class="stage-overview-card phase3-setup-card">
            <div class="stage-card-top">
                <h3 class="stage-card-title">${stageTitle}</h3>
                <span class="stage-phase-pill">${stageBadge}</span>
            </div>
            <p class="phase3-setup-desc">${stageDesc}</p>

            ${errHtml}

            <div class="phase3-setup-stats-row">
                <div class="phrase-stat-pill">📚 Tổng số cụm: <strong>${stats.total}</strong></div>
                <div class="phrase-stat-pill">💾 Đã lưu Cache: <strong>${stats.cachedCount} / ${stats.total}</strong></div>
                <div class="phrase-stat-pill">📦 Chia đợt tự động: <strong>${PHRASE_AI_BATCH_SIZE} cụm/lần</strong></div>
                ${hasKey
                    ? `<button type="button" class="btn btn-secondary btn-sm" onclick="openAiSettingsModal()">⚡ ${escapeHtml(modelLabel)}</button>`
                    : `<button type="button" class="btn btn-outline btn-sm" onclick="openAiSettingsModal()">🔑 Cài đặt Gemini API Key</button>`}
            </div>

            <div class="phase3-setup-cta-row">
                <button type="button" id="${isPart2 ? 'btnGenPart2AI' : 'btnGenPart3AI'}" class="btn btn-primary" onclick="generatePhraseStageExercises('${stageKey}', 'missing')">
                    ✨ ${isPart2 ? 'Sinh bộ câu hỏi AI &amp; Lưu Cache' : 'Sinh đề dịch AI &amp; Lưu Cache'} (${stats.missingItems.length > 0 ? stats.missingItems.length : stats.total} cụm)
                </button>
                ${!isHub ? `<button type="button" class="btn btn-ghost btn-sm" onclick="switchSetTab('manage')">✏️ Chỉnh sửa danh sách cụm từ</button>` : ''}
            </div>
        </div>
        ${renderPhraseCatalogPanel()}
    `;
}

window.switchPart2GenModelAndRetry = function(modelId) {
    const { apiKey } = getGeminiSettings();
    saveGeminiSettings(apiKey, normalizeGeminiModel(modelId));
    showToast(`⚡ Đã chuyển sang ${GEMINI_MODEL_LABELS[normalizeGeminiModel(modelId)] || modelId} — đang sinh tiếp...`);
    return generatePhraseStageExercises('part2', 'missing');
};

window.switchPart3GenModelAndRetry = function(modelId) {
    const { apiKey } = getGeminiSettings();
    saveGeminiSettings(apiKey, normalizeGeminiModel(modelId));
    showToast(`⚡ Đã chuyển sang ${GEMINI_MODEL_LABELS[normalizeGeminiModel(modelId)] || modelId} — đang sinh tiếp...`);
    return generatePhraseStageExercises('part3', 'missing');
};

function normalizePhraseInput(str) {
    if (!str) return '';
    return String(str)
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"')
        .trim()
        .replace(/^[.,!?;:]+|[.,!?;:]+$/g, '')
        .replace(/\s+/g, ' ')
        .toLowerCase();
}

const PHRASE_LOW_VALUE_WORDS = new Set([
    'i', 'a', 'an', 'the', 'you', 'your', 'my', 'we', 'our',
    'is', 'am', 'are', 'to', 'of', 'in', 'for', 'it', 'that', 'this'
]);

function isPhraseTokenSelectable(token) {
    const t = String(token || '').trim();
    if (!t) return false;
    // Skip grammatical slot placeholders like [N], [V], [sth], (N), etc.
    if (/^[\[\(].*[\]\)]$/.test(t)) return false;
    const stripped = t.replace(/^[.,!?;:()"']+|[.,!?;:()"']+$/g, '');
    return /[a-zA-Z0-9]/.test(stripped);
}

function buildHintMaskForPhrase(text, maxUnderscores = 6) {
    return String(text || '')
        .split(/\s+/)
        .filter(Boolean)
        .map(w => {
            const cleanW = w.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '');
            if (!cleanW) return w;
            if (cleanW.length > 2) return `${cleanW[0]}${'_'.repeat(Math.min(cleanW.length - 1, maxUnderscores))}`;
            if (cleanW.length === 2) return `${cleanW[0]}_`;
            return cleanW;
        })
        .join(' ');
}

function buildPhraseChunkPrompt(eng, clozeMode = 'random', forcedRange = null) {
    const clean = (eng || '').trim().replace(/\s+/g, ' ');
    if (!clean) {
        return {
            prefix: '', suffix: '', targetBlank: '', fullEng: '', accepted: [],
            isSingleWord: true, hintMask: '', blankWordCount: 0, startIndex: 0, endIndex: 0, clozeMode
        };
    }

    const words = clean.split(' ');
    if (words.length <= 1) {
        const w = words[0];
        const hintMask = w.length > 2 ? `${w[0]}${'_'.repeat(Math.min(w.length - 1, 7))}` : w;
        const cleanBlank = w.replace(/^[.,!?;:()"]+|[.,!?;:()"]+$/g, '') || w;
        return {
            prefix: '',
            suffix: '',
            targetBlank: cleanBlank,
            fullEng: clean,
            accepted: [normalizePhraseInput(cleanBlank), normalizePhraseInput(clean)].filter((v, i, a) => v && a.indexOf(v) === i),
            isSingleWord: true,
            hintMask,
            blankWordCount: 1,
            startIndex: 0,
            endIndex: 0,
            clozeMode: 'single'
        };
    }

    const mode = ['random', 'single', 'multi', 'full'].includes(clozeMode) ? clozeMode : 'random';
    const selectableIndices = [];
    words.forEach((tok, idx) => {
        if (isPhraseTokenSelectable(tok)) selectableIndices.push(idx);
    });
    if (selectableIndices.length === 0) {
        selectableIndices.push(words.length - 1);
    }

    // Build contiguous multi-word span candidates (2 or 3 words) skipping placeholders like [N]
    const multiSpans = [];
    const maxLen = Math.min(3, Math.max(2, words.length - 1));
    for (let len = 2; len <= maxLen; len++) {
        for (let s = 0; s <= words.length - len; s++) {
            const e = s + len - 1;
            const slice = words.slice(s, e + 1);
            // Leave at least 1 token visible as anchor & keep all hidden tokens selectable
            if (len < words.length && slice.every(isPhraseTokenSelectable)) {
                const hasContent = slice.some(t => !PHRASE_LOW_VALUE_WORDS.has(t.replace(/^[.,!?;:()"']+|[.,!?;:()"']+$/g, '').toLowerCase()));
                multiSpans.push({ start: s, end: e, hasContent });
            }
        }
    }

    let startIdx = words.length - 1;
    let endIdx = words.length - 1;

    if (forcedRange && Number.isInteger(forcedRange.start) && Number.isInteger(forcedRange.end)) {
        startIdx = Math.max(0, Math.min(words.length - 1, forcedRange.start));
        endIdx = Math.max(startIdx, Math.min(words.length - 1, forcedRange.end));
    } else {
        let effectiveStyle = mode === 'full' ? 'single' : mode;
        if (mode === 'random') {
            if (words.length >= 4 && multiSpans.length > 0) {
                effectiveStyle = Math.random() < 0.45 ? 'multi' : 'single';
            } else if (words.length === 3 && multiSpans.length > 0) {
                effectiveStyle = Math.random() < 0.3 ? 'multi' : 'single';
            } else {
                effectiveStyle = 'single';
            }
        }

        if (effectiveStyle === 'multi' && multiSpans.length > 0) {
            const preferredSpans = multiSpans.filter(sp => sp.hasContent);
            const pool = preferredSpans.length > 0 ? preferredSpans : multiSpans;
            const pick = pool[Math.floor(Math.random() * pool.length)];
            startIdx = pick.start;
            endIdx = pick.end;
        } else {
            // Single random selectable keyword (for >=4 words prefer content words; for 2-3 words allow prepositions/particles too)
            let pool = selectableIndices;
            if (words.length >= 4) {
                const contentOnly = selectableIndices.filter(idx => {
                    const bare = words[idx].replace(/^[.,!?;:()"']+|[.,!?;:()"']+$/g, '').toLowerCase();
                    return !PHRASE_LOW_VALUE_WORDS.has(bare);
                });
                if (contentOnly.length >= 1) pool = contentOnly;
            }
            const pickIdx = pool[Math.floor(Math.random() * pool.length)];
            startIdx = pickIdx;
            endIdx = pickIdx;
        }
    }

    const slice = words.slice(startIdx, endIdx + 1);
    const firstRaw = slice[0];
    const lastRaw = slice[slice.length - 1];
    const leadPunctMatch = firstRaw.match(/^([.,!?;:()"]+)/);
    const trailPunctMatch = lastRaw.match(/([.,!?;:()"]+)$/);

    const leadPunct = leadPunctMatch ? leadPunctMatch[1] : '';
    const trailPunct = trailPunctMatch ? trailPunctMatch[1] : '';

    const cleanedSlice = slice.map((tok, i) => {
        let s = tok;
        if (i === 0 && leadPunct) s = s.slice(leadPunct.length);
        if (i === slice.length - 1 && trailPunct) s = s.slice(0, s.length - trailPunct.length);
        return s;
    });

    const targetBlank = cleanedSlice.join(' ').trim() || slice.join(' ');
    const prefixBase = words.slice(0, startIdx).join(' ');
    const suffixBase = words.slice(endIdx + 1).join(' ');
    const prefix = prefixBase ? (leadPunct ? `${prefixBase} ${leadPunct}` : prefixBase) : leadPunct;
    const suffix = suffixBase ? (trailPunct ? `${trailPunct} ${suffixBase}` : suffixBase) : trailPunct;

    const normBlank = normalizePhraseInput(targetBlank);
    const normFull = normalizePhraseInput(clean);
    const blankWordCount = targetBlank.split(/\s+/).filter(Boolean).length;

    return {
        prefix,
        suffix,
        targetBlank,
        fullEng: clean,
        accepted: normBlank === normFull ? [normFull] : [normBlank, normFull],
        isSingleWord: false,
        hintMask: buildHintMaskForPhrase(targetBlank, 6),
        blankWordCount,
        startIndex: startIdx,
        endIndex: endIdx,
        clozeMode: mode
    };
}

function safeParseAiJson(text) {
    if (!text) return null;
    if (typeof text === 'object') return text;
    let clean = String(text).trim();
    try {
        return JSON.parse(clean);
    } catch (e) {
        // Fallback: strip markdown ```json fences if present
        clean = clean.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
        try {
            return JSON.parse(clean);
        } catch (e2) {
            const firstBrace = clean.indexOf('{');
            const lastBrace = clean.lastIndexOf('}');
            if (firstBrace !== -1 && lastBrace > firstBrace) {
                try {
                    return JSON.parse(clean.slice(firstBrace, lastBrace + 1));
                } catch (e3) {
                    return null;
                }
            }
            return null;
        }
    }
}

/**
 * Computes clean word-level LCS diff between learner's original sentence and AI's corrected sentence.
 */
function computeWordDiffHtml(originalSentence, correctedSentence) {
    const orig = (originalSentence || '').trim();
    const corr = (correctedSentence || '').trim();
    if (!orig && !corr) return '';
    if (!corr || orig === corr) {
        return `<span style="color: var(--success); font-weight: 600;">✅ Không có lỗi sai nào cần sửa — Câu của bạn chuẩn xác!</span>`;
    }

    const a = orig.split(/\s+/).filter(Boolean);
    const b = corr.split(/\s+/).filter(Boolean);
    const m = a.length;
    const n = b.length;

    // Classic DP table for LCS
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = m - 1; i >= 0; i--) {
        for (let j = n - 1; j >= 0; j--) {
            if (a[i] === b[j]) {
                dp[i][j] = 1 + dp[i + 1][j + 1];
            } else {
                dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
            }
        }
    }

    const tokens = [];
    let i = 0;
    let j = 0;
    while (i < m && j < n) {
        if (a[i] === b[j]) {
            tokens.push(escapeHtml(a[i]));
            i++;
            j++;
        } else if (dp[i + 1][j] >= dp[i][j + 1]) {
            tokens.push(`<span class="diff-removed">${escapeHtml(a[i])}</span>`);
            i++;
        } else {
            tokens.push(`<span class="diff-added">${escapeHtml(b[j])}</span>`);
            j++;
        }
    }
    while (i < m) {
        tokens.push(`<span class="diff-removed">${escapeHtml(a[i])}</span>`);
        i++;
    }
    while (j < n) {
        tokens.push(`<span class="diff-added">${escapeHtml(b[j])}</span>`);
        j++;
    }

    return tokens.join(' ');
}

function clampCriterionScore(val, fallback = 4) {
    const num = Number(val);
    if (isNaN(num)) return fallback;
    return Math.max(0, Math.min(5, Math.round(num * 10) / 10));
}

/**
 * Shared AI Feedback Card Renderer (used across Part 4 in Phase 2, and Parts 2 & 3 in Phase 3).
 */
function renderAiFeedbackCard(feedbackData, userSentence, metaInfo = null) {
    if (!feedbackData || typeof feedbackData !== 'object') {
        return `<div class="ai-feedback-preview-card"><p style="color: var(--danger);">Không thể đọc dữ liệu đánh giá từ AI.</p></div>`;
    }

    const score = clampCriterionScore(feedbackData.score, 0);
    const band = feedbackData.toeic_band || 'TOEIC Writing';
    const verdict = feedbackData.verdict || (score >= 4 ? 'Tốt' : score >= 2.5 ? 'Khá' : 'Cần sửa');
    const usedTarget = feedbackData.used_target_phrase !== false;
    const badgeClass = score >= 4 ? '' : (score >= 2.5 ? 'score-mid' : 'score-low');

    const criteria = feedbackData.criteria || {};
    const critList = [
        { label: 'Ngữ pháp', val: clampCriterionScore(criteria.grammar, score) },
        { label: 'Từ vựng', val: clampCriterionScore(criteria.vocabulary, score) },
        { label: 'Độ tự nhiên', val: clampCriterionScore(criteria.naturalness, score) },
        { label: 'Mạch lạc', val: clampCriterionScore(criteria.coherence, score) }
    ];

    const criteriaHtml = critList.map(c => {
        const pct = Math.round((c.val / 5) * 100);
        return `
            <div class="ai-criterion-item">
                <div class="ai-criterion-head">
                    <span>${c.label}</span>
                    <span>${c.val} / 5</span>
                </div>
                <div class="ai-criterion-bar">
                    <div class="ai-criterion-fill" style="width: ${pct}%;"></div>
                </div>
            </div>
        `;
    }).join('');

    const corrected = (feedbackData.corrected_sentence || userSentence || '').trim();
    const diffHtml = computeWordDiffHtml(userSentence, corrected);

    const errorNotes = Array.isArray(feedbackData.error_notes) ? feedbackData.error_notes : [];
    const errorNotesHtml = errorNotes.length > 0
        ? `<ul class="ai-error-notes-list">${errorNotes.map(n => `
            <li>
                <span class="diff-removed">${escapeHtml(n.wrong || '')}</span> &rarr;
                <span class="diff-added">${escapeHtml(n.fix || '')}</span>:
                <span style="color: var(--text-muted);">${escapeHtml(n.reason || '')}</span>
            </li>`).join('')}</ul>`
        : '';

    const nativeList = Array.isArray(feedbackData.native_suggestions) ? feedbackData.native_suggestions.filter(Boolean) : [];
    const nativeHtml = nativeList.length > 0
        ? nativeList.map(sent => `
            <div class="ai-native-item">
                <strong style="color: var(--text-main);">"${escapeHtml(sent)}"</strong>
                <button type="button" class="btn btn-ghost btn-sm" data-phrase="${escapeHtml(sent)}" onclick="speakWord(this.getAttribute('data-phrase'), 'en-US')" title="Nghe phát âm">🔊</button>
            </div>`).join('')
        : `<div class="ai-native-item"><strong>"${escapeHtml(corrected)}"</strong></div>`;

    const modelName = metaInfo?.model ? (GEMINI_MODEL_LABELS[metaInfo.model] || metaInfo.model) : '';
    const fallbackNote = (metaInfo?.fallbackFrom && metaInfo.fallbackFrom !== metaInfo.model)
        ? `⚡ Dự phòng tự động từ ${escapeHtml(GEMINI_MODEL_LABELS[metaInfo.fallbackFrom] || metaInfo.fallbackFrom)} • `
        : '';
    const modelFooterText = modelName
        ? `<div style="font-size: 11px; color: var(--text-subtle); text-align: right;">${fallbackNote}Chấm bởi ${escapeHtml(modelName)}${metaInfo.latencyMs ? ` • ${metaInfo.latencyMs}ms` : ''}</div>`
        : '';

    return `
        <div class="ai-feedback-preview-card">
            <div class="ai-feedback-header">
                <div>
                    <strong style="font-size: 14.5px; color: var(--text-main);">📋 Kết quả AI Nhận xét</strong>
                    <div style="font-size: 12px; color: var(--text-muted);">Quy đổi: <strong>${escapeHtml(band)}</strong> • ${escapeHtml(verdict)}</div>
                </div>
                <span class="ai-score-badge ${badgeClass}">${score} / 5 ⭐ • ${escapeHtml(verdict)}</span>
            </div>

            ${!usedTarget ? `
                <div style="padding: 8px 12px; border-radius: 8px; background: var(--warning-bg); border: 1px solid rgba(245, 158, 11, 0.35); color: var(--warning); font-size: 12.5px;">
                    ⚠️ Câu của bạn chưa sử dụng đúng cụm từ mục tiêu. Hãy thử viết lại có chứa cụm từ yêu cầu nhé!
                </div>
            ` : ''}

            <div class="ai-criteria-grid">
                ${criteriaHtml}
            </div>

            <div class="ai-diff-box">
                <div class="ai-box-label">🔍 So sánh &amp; Sửa lỗi (Diff Highlight)</div>
                <div style="line-height: 1.6;">${diffHtml}</div>
                ${errorNotesHtml}
            </div>

            <div class="ai-native-box">
                <div class="ai-box-label">💡 Câu chuẩn bản xứ / TOEIC (Native Rephrase)</div>
                ${nativeHtml}
            </div>

            <div class="ai-explain-box">
                <div class="ai-box-label">📖 Giải thích &amp; Góp ý (Tiếng Việt)</div>
                <div style="color: var(--text-muted);">${escapeHtml(feedbackData.overall_explanation_vi || 'Hãy tiếp tục luyện viết thêm để thành thạo cụm từ này.')}</div>
            </div>

            ${modelFooterText}
        </div>
    `;
}

function renderEmptyPhraseStateHtml() {
    const isHub = isVirtualHubIndex(currentSetIndex);
    return `
        <div class="stage-overview-card" style="text-align: center; padding: 36px 20px;">
            <div style="font-size: 40px; margin-bottom: 10px;">🧩</div>
            <h3 style="margin-bottom: 8px; color: var(--text-main);">
                ${currentPhraseFilter === 'starred'
                    ? 'Chưa có cụm từ nào được đánh dấu ⭐ Cần ôn'
                    : 'Bộ cụm từ này chưa có mục nào'}
            </h3>
            <p style="font-size: 14px; color: var(--text-muted); margin-bottom: 16px;">
                ${currentPhraseFilter === 'starred'
                    ? 'Hãy đánh dấu ⭐ một vài cụm từ trong bảng học để ôn tập trung hoặc chuyển bộ lọc sang Tất cả.'
                    : 'Hãy thêm các cụm từ / collocations vào bộ này để bắt đầu luyện tập và thực hành với AI.'}
            </p>
            ${currentPhraseFilter === 'starred'
                ? `<button class="btn btn-primary btn-sm" onclick="setPhraseFilter('all')">Hiện tất cả cụm từ</button>`
                : (!isHub ? `<button class="btn btn-primary btn-sm" onclick="switchSetTab('manage')">➕ Thêm cụm từ ngay</button>` : '')}
        </div>
    `;
}

window.togglePhraseItemStar = function(wordIndex, event) {
    if (event) event.stopPropagation();
    toggleStarWord(wordIndex, event);

    // Sync starred flag in current Part 1 deck without resetting session progress
    const set = getCurrentSet();
    const updatedFlag = Boolean(set && set.words[wordIndex] && set.words[wordIndex].starred);
    part1State.deck.forEach(d => {
        if (d.wordIndex === wordIndex) d.starred = updatedFlag;
    });

    renderPhraseAIBanner();
    if (currentPhraseStage === 'part1') {
        const starBtn = document.getElementById('part1CardStarBtn');
        if (starBtn) {
            starBtn.classList.toggle('active', updatedFlag);
            starBtn.textContent = updatedFlag ? '⭐ Đã đánh dấu' : '☆ Đánh dấu ôn';
        }
    } else if (currentPhraseStage === 'part4') {
        renderPhraseAIWorkspace();
    }
};

// ==========================================================================
// PART 1 ENGINE: COLLOCATION REFLEX (OFFLINE, KEYBOARD-FIRST)
// ==========================================================================

function formatPart1HighlightedPhrase(card) {
    if (!card || !card.chunk) return escapeHtml(card?.eng || '');
    const ch = card.chunk;
    if (ch.isSingleWord || !ch.targetBlank) {
        return `<mark class="part1-answer-highlight">${escapeHtml(card.eng)}</mark>${renderPatternBadgeHtml(card.pattern)}`;
    }
    const pre = ch.prefix ? `${escapeHtml(ch.prefix)} ` : '';
    const mid = `<mark class="part1-answer-highlight">${escapeHtml(ch.targetBlank)}</mark>`;
    const suf = ch.suffix ? ` ${escapeHtml(ch.suffix)}` : '';
    return `${pre}${mid}${suf}${renderPatternBadgeHtml(card.pattern)}`;
}

function getPart1InputPlaceholder(card) {
    if (!card) return 'Gõ đáp án...';
    if (part1State.mode === 'full') return 'Gõ cả cụm từ tiếng Anh...';
    if (card.chunk && card.chunk.isSingleWord) {
        return (part1State.showFirstLetterHint && card.chunk.hintMask)
            ? `Gõ cả từ (${card.chunk.hintMask})...`
            : 'Gõ cả từ tiếng Anh...';
    }
    const wc = (card.chunk && card.chunk.blankWordCount) || 1;
    if (part1State.showFirstLetterHint && card.chunk && card.chunk.hintMask) {
        return `Gõ ${wc} từ (${card.chunk.hintMask})...`;
    }
    return `Gõ ${wc} từ còn thiếu...`;
}

function normalizePart1Mode(mode) {
    if (mode === 'chunk') return 'random';
    return ['random', 'single', 'multi', 'full'].includes(mode) ? mode : 'random';
}

function ensurePart1Session(items, forceReset = false, customDeck = null) {
    const contextKey = `${currentSetIndex}::${currentPhraseFilter}::${items.map(i => `${i.wordIndex}:${i.eng}:${i.pattern || ''}:${i.vie}`).join('|')}`;
    if (!forceReset && !customDeck && part1State.contextKey === contextKey && part1State.deck.length > 0) {
        return;
    }

    const activeMode = normalizePart1Mode(part1State.mode);
    part1State.mode = activeMode;
    const sourceList = customDeck || items;
    part1State.contextKey = contextKey;
    part1State.deck = sourceList.map(it => ({
        ...it,
        chunk: buildPhraseChunkPrompt(it.eng, activeMode)
    }));
    part1State.currentIndex = 0;
    part1State.userInput = '';
    part1State.status = 'idle';
    part1State.correctCount = 0;
    part1State.wrongCount = 0;
    part1State.streak = 0;
    part1State.bestStreak = 0;
    part1State.answeredMap = {};
    part1State.wrongItems = [];
    part1State.isCompleted = false;
}

window.togglePart1Mode = function(mode) {
    const nextMode = normalizePart1Mode(mode);
    part1State.mode = nextMode;
    part1State.deck = part1State.deck.map(it => ({
        ...it,
        chunk: buildPhraseChunkPrompt(it.eng, nextMode)
    }));
    part1State.userInput = '';
    part1State.status = 'idle';
    renderPhraseAIWorkspace();
    setTimeout(() => document.getElementById('part1ReflexInput')?.focus(), 30);
};

window.rerollPart1Card = function() {
    const card = part1State.deck[part1State.currentIndex];
    if (!card || part1State.mode === 'full') return;

    const prevKey = `${card.chunk?.startIndex}:${card.chunk?.endIndex}`;
    let nextChunk = buildPhraseChunkPrompt(card.eng, part1State.mode);
    for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = buildPhraseChunkPrompt(card.eng, part1State.mode);
        if (`${candidate.startIndex}:${candidate.endIndex}` !== prevKey) {
            nextChunk = candidate;
            break;
        }
    }
    card.chunk = nextChunk;
    part1State.userInput = '';
    part1State.status = 'idle';
    renderPhraseAIWorkspace();
    setTimeout(() => document.getElementById('part1ReflexInput')?.focus(), 30);
};

window.togglePart1Hint = function() {
    part1State.showFirstLetterHint = !part1State.showFirstLetterHint;
    const card = part1State.deck[part1State.currentIndex];
    const hintBtn = document.getElementById('btnPart1HintToggle');
    if (hintBtn) {
        hintBtn.classList.toggle('active', part1State.showFirstLetterHint);
        hintBtn.textContent = part1State.showFirstLetterHint ? '💡 Chữ đầu: BẬT' : '💡 Chữ đầu: TẮT';
    }
    const inputEl = document.getElementById('part1ReflexInput');
    if (inputEl && card) {
        inputEl.placeholder = getPart1InputPlaceholder(card);
        inputEl.focus();
    } else {
        renderPhraseAIWorkspace();
    }
};

window.shufflePart1Deck = function() {
    const items = getFilteredPhraseItems();
    if (items.length === 0) return;
    ensurePart1Session(items, true, shuffleArray(items));
    renderPhraseAIWorkspace();
    showToast('🔀 Đã trộn ngẫu nhiên danh sách cụm từ!');
    setTimeout(() => document.getElementById('part1ReflexInput')?.focus(), 30);
};

window.restartPart1 = function() {
    const items = getFilteredPhraseItems();
    ensurePart1Session(items, true);
    renderPhraseAIWorkspace();
    setTimeout(() => document.getElementById('part1ReflexInput')?.focus(), 30);
};

window.retryPart1WrongOnly = function() {
    if (!part1State.wrongItems || part1State.wrongItems.length === 0) return;
    const allItems = getFilteredPhraseItems();
    const subset = [...part1State.wrongItems];
    ensurePart1Session(allItems, true, subset);
    renderPhraseAIWorkspace();
    setTimeout(() => document.getElementById('part1ReflexInput')?.focus(), 30);
};

window.starAllPart1Wrong = function() {
    if (!part1State.wrongItems || part1State.wrongItems.length === 0) return;
    const set = getCurrentSet();
    if (!set) return;
    let changed = 0;
    part1State.wrongItems.forEach(item => {
        const w = set.words[item.wordIndex];
        if (w && !w.starred) {
            toggleStarWord(item.wordIndex, null, true);
            changed++;
        }
    });
    if (changed > 0) {
        renderPhraseAIBanner();
        showToast(`⭐ Đã đánh dấu ${changed} cụm từ sai vào Sổ tay cần ôn!`);
    } else {
        showToast('⭐ Tất cả các cụm từ sai đều đã được đánh dấu trước đó.');
    }
};

window.handlePart1Input = function(val) {
    part1State.userInput = val;
};

window.submitPart1Answer = function() {
    const card = part1State.deck[part1State.currentIndex];
    if (!card) return;

    // Second Enter advances smoothly after checking or revealing
    if (part1State.status !== 'idle') {
        nextPart1Card();
        return;
    }

    const inputEl = document.getElementById('part1ReflexInput');
    const rawVal = inputEl ? inputEl.value : part1State.userInput;
    const normUser = normalizePhraseInput(rawVal);

    if (!normUser) {
        showToast('✍️ Hãy nhập đáp án trước khi nhấn Enter (hoặc F2 để xem gợi ý).');
        if (inputEl) inputEl.focus();
        return;
    }

    part1State.userInput = rawVal;
    const validTargets = part1State.mode === 'full'
        ? [normalizePhraseInput(card.eng)]
        : card.chunk.accepted;

    const isRight = validTargets.includes(normUser);
    const firstAttempt = !(part1State.currentIndex in part1State.answeredMap);

    if (isRight) {
        part1State.status = 'correct';
        if (firstAttempt) {
            part1State.answeredMap[part1State.currentIndex] = 'correct';
            part1State.correctCount++;
            part1State.streak++;
            if (part1State.streak > part1State.bestStreak) {
                part1State.bestStreak = part1State.streak;
            }
        }
        if (isAutoSpeakEnabled) {
            speakWord(card.eng, 'en-US');
        }
    } else {
        part1State.status = 'wrong';
        if (firstAttempt) {
            part1State.answeredMap[part1State.currentIndex] = 'wrong';
            part1State.wrongCount++;
            part1State.streak = 0;
            if (!part1State.wrongItems.some(w => w.wordIndex === card.wordIndex && w.eng === card.eng)) {
                part1State.wrongItems.push(card);
            }
        }
    }

    renderPhraseAIWorkspace();
    setTimeout(() => {
        const nextFocus = document.getElementById('part1ReflexInput') || document.getElementById('part1NextBtn');
        if (nextFocus) nextFocus.focus();
    }, 20);
};

window.revealPart1Answer = function() {
    const card = part1State.deck[part1State.currentIndex];
    if (!card) return;

    const answerToFill = part1State.mode === 'full' ? card.eng : card.chunk.targetBlank;
    part1State.userInput = answerToFill;
    part1State.status = 'revealed';

    if (!(part1State.currentIndex in part1State.answeredMap)) {
        part1State.answeredMap[part1State.currentIndex] = 'wrong';
        part1State.wrongCount++;
        part1State.streak = 0;
        if (!part1State.wrongItems.some(w => w.wordIndex === card.wordIndex && w.eng === card.eng)) {
            part1State.wrongItems.push(card);
        }
    }

    if (isAutoSpeakEnabled) {
        speakWord(card.eng, 'en-US');
    }

    renderPhraseAIWorkspace();
    setTimeout(() => document.getElementById('part1ReflexInput')?.focus(), 20);
};

window.retryCurrentPart1Card = function() {
    part1State.userInput = '';
    part1State.status = 'idle';
    renderPhraseAIWorkspace();
    setTimeout(() => document.getElementById('part1ReflexInput')?.focus(), 20);
};

window.nextPart1Card = function() {
    if (part1State.currentIndex + 1 >= part1State.deck.length) {
        part1State.isCompleted = true;
    } else {
        part1State.currentIndex++;
        part1State.userInput = '';
        part1State.status = 'idle';
    }
    renderPhraseAIWorkspace();
    if (!part1State.isCompleted) {
        setTimeout(() => document.getElementById('part1ReflexInput')?.focus(), 30);
    }
};

window.jumpToPart1Card = function(idx) {
    if (idx < 0 || idx >= part1State.deck.length) return;
    part1State.isCompleted = false;
    part1State.currentIndex = idx;
    part1State.userInput = '';
    part1State.status = 'idle';
    renderPhraseAIWorkspace();
    document.getElementById('phraseAiWorkspace')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    setTimeout(() => document.getElementById('part1ReflexInput')?.focus(), 25);
};

window.handlePart1Keydown = function(event) {
    if (!event) return;
    if (event.key === 'Enter') {
        event.preventDefault();
        submitPart1Answer();
    } else if (event.key === 'F2') {
        event.preventDefault();
        revealPart1Answer();
    } else if (event.key === 'Tab') {
        event.preventDefault();
        const card = part1State.deck[part1State.currentIndex];
        if (card) speakWord(card.eng, 'en-US');
    } else if (event.altKey && (event.key === 's' || event.key === 'S')) {
        event.preventDefault();
        const card = part1State.deck[part1State.currentIndex];
        if (card) togglePhraseItemStar(card.wordIndex, event);
    }
};

function buildPhraseCatalogContext() {
    if (currentPhraseStage === 'part1') {
        const items = part1State.deck || [];
        return {
            stage: 'part1',
            title: 'Mục lục cụm từ',
            total: items.length,
            doneCount: Object.values(part1State.answeredMap || {}).filter(v => v === 'correct').length,
            items,
            currentIndex: part1State.currentIndex,
            selectFn: 'jumpToPart1Card',
            filters: [
                { id: 'all', label: 'Tất cả' },
                { id: 'todo', label: 'Chưa làm' },
                { id: 'wrong', label: 'Cần ôn (!)' }
            ],
            getItemMeta: (item, idx) => {
                const st = part1State.answeredMap[idx];
                if (st === 'correct') return { badgeText: '✓ Đúng', badgeClass: 'cat-done', category: 'done' };
                if (st === 'wrong') return { badgeText: '! Cần ôn', badgeClass: 'cat-warn', category: 'wrong' };
                return { badgeText: 'Chưa làm', badgeClass: 'cat-todo', category: 'todo' };
            }
        };
    }

    if (currentPhraseStage === 'part2') {
        const items = (part2State.deck && part2State.deck.length > 0) ? part2State.deck : getFilteredPhraseItems();
        let doneCount = 0;
        items.forEach(it => {
            const att = getPhraseAiAttempt(currentSetIndex, 'part2', it.eng);
            if (att && att.status === 'correct') doneCount++;
        });
        return {
            stage: 'part2',
            title: 'Mục lục cụm từ',
            total: items.length,
            doneCount,
            items,
            currentIndex: part2State.currentIndex,
            selectFn: 'jumpToPart2Card',
            filters: [
                { id: 'all', label: 'Tất cả' },
                { id: 'todo', label: 'Chưa làm' },
                { id: 'wrong', label: 'Cần ôn (!)' }
            ],
            getItemMeta: (item) => {
                const ex = getPhraseAiCachedExercise(currentSetIndex, 'part2', item.eng);
                const att = getPhraseAiAttempt(currentSetIndex, 'part2', item.eng);
                if (att && att.status === 'correct') {
                    return { badgeText: '✓ Đúng', badgeClass: 'cat-done', category: 'done' };
                }
                if (att && (att.status === 'wrong' || att.status === 'revealed')) {
                    return {
                        badgeText: att.status === 'revealed' ? '💡 Đã xem' : '! Cần ôn',
                        badgeClass: 'cat-warn',
                        category: 'wrong'
                    };
                }
                if (!ex) {
                    return { badgeText: 'Chưa tạo AI', badgeClass: 'cat-todo', category: 'todo' };
                }
                return { badgeText: 'Sẵn sàng', badgeClass: 'cat-todo', category: 'todo' };
            }
        };
    }

    if (currentPhraseStage === 'part3') {
        const items = getFilteredPhraseItems();
        const doneCount = items.filter(it => {
            const att = getPhraseAiAttempt(currentSetIndex, 'part3', it.eng);
            return Boolean(att && att.feedback);
        }).length;
        return {
            stage: 'part3',
            title: 'Mục lục cụm từ',
            total: items.length,
            doneCount,
            items,
            currentIndex: part3State.currentIndex,
            selectFn: 'selectPart3Phrase',
            filters: [
                { id: 'all', label: 'Tất cả' },
                { id: 'todo', label: 'Chưa dịch' },
                { id: 'done', label: 'Đã chấm ⭐' }
            ],
            getItemMeta: (item) => {
                const att = getPhraseAiAttempt(currentSetIndex, 'part3', item.eng);
                if (att && att.feedback) {
                    const s = clampCriterionScore(att.feedback.score, 0);
                    return { badgeText: `${s} ⭐`, badgeClass: 'cat-done', category: 'done' };
                }
                const ex = getPhraseAiCachedExercise(currentSetIndex, 'part3', item.eng);
                if (!ex) {
                    return { badgeText: 'Chưa tạo AI', badgeClass: 'cat-todo', category: 'todo' };
                }
                return { badgeText: 'Chưa dịch', badgeClass: 'cat-todo', category: 'todo' };
            }
        };
    }

    const items = getFilteredPhraseItems();
    const history = loadPart4History(currentSetIndex);
    const doneCount = items.filter(it => Boolean(history[normalizePhraseInput(it.eng)])).length;
    return {
        stage: 'part4',
        title: 'Mục lục cụm từ',
        total: items.length,
        doneCount,
        items,
        currentIndex: part4State.currentIndex,
        selectFn: 'selectPart4Phrase',
        filters: [
            { id: 'all', label: 'Tất cả' },
            { id: 'todo', label: 'Chưa luyện' },
            { id: 'done', label: 'Đã chấm ⭐' }
        ],
        getItemMeta: (item) => {
            const entry = history[normalizePhraseInput(item.eng)];
            if (entry && entry.feedback) {
                const s = clampCriterionScore(entry.feedback.score, 0);
                return { badgeText: `${s} ⭐`, badgeClass: 'cat-done', category: 'done' };
            }
            return { badgeText: 'Chưa luyện', badgeClass: 'cat-todo', category: 'todo' };
        }
    };
}

function renderPhraseCatalogGridHtml(ctx) {
    const validIds = ctx.filters.map(f => f.id);
    const activeFilter = validIds.includes(phraseCatalogState.filter) ? phraseCatalogState.filter : 'all';
    const q = (phraseCatalogState.query || '').trim().toLowerCase();

    const matched = ctx.items.map((item, idx) => ({ item, idx, meta: ctx.getItemMeta(item, idx) }))
        .filter(({ item, meta }) => {
            const matchesFilter = activeFilter === 'all' || meta.category === activeFilter;
            const matchesQuery = !q
                || (item.eng || '').toLowerCase().includes(q)
                || (item.vie || '').toLowerCase().includes(q)
                || (item.pattern || '').toLowerCase().includes(q);
            return matchesFilter && matchesQuery;
        });

    if (matched.length === 0) {
        return `<div class="phrase-catalog-empty">Không có cụm từ nào khớp với bộ lọc hiện tại.</div>`;
    }

    return matched.map(({ item, idx, meta }) => {
        const isActive = idx === ctx.currentIndex;
        const numLabel = `#${String(idx + 1).padStart(2, '0')}`;
        return `
            <button type="button" class="phrase-catalog-card ${isActive ? 'is-active' : ''} ${meta.badgeClass}" onclick="${ctx.selectFn}(${idx})" title="${escapeHtml(item.eng)} — ${escapeHtml(item.vie)}">
                <div class="catalog-card-top">
                    <div class="catalog-card-title-wrap">
                        <span class="catalog-num-pill">${numLabel}</span>
                        <span class="catalog-card-eng">${escapeHtml(item.eng)}</span>
                        ${renderPatternBadgeHtml(item.pattern, 'is-chip')}
                    </div>
                    <div class="catalog-card-status">
                        ${item.starred ? '<span title="Đã đánh dấu ⭐">⭐</span>' : ''}
                        <span class="catalog-status-badge ${meta.badgeClass}">${escapeHtml(meta.badgeText)}</span>
                    </div>
                </div>
                <div class="catalog-card-vie">${escapeHtml(item.vie || '(Chưa có nghĩa)')}</div>
            </button>
        `;
    }).join('');
}

function refreshPhraseCatalogUI() {
    const ctx = buildPhraseCatalogContext();
    const validIds = ctx.filters.map(f => f.id);
    if (!validIds.includes(phraseCatalogState.filter)) phraseCatalogState.filter = 'all';

    const gridEl = document.getElementById('phraseCatalogGrid');
    if (gridEl) {
        gridEl.innerHTML = renderPhraseCatalogGridHtml(ctx);
        gridEl.style.display = phraseCatalogState.collapsed ? 'none' : '';
    }
    const collapseBtn = document.getElementById('btnToggleCatalogCollapse');
    if (collapseBtn) {
        collapseBtn.textContent = phraseCatalogState.collapsed ? '▸ Mở danh sách' : '▾ Thu gọn';
    }
    ctx.filters.forEach(f => {
        const chip = document.getElementById(`catalogFilterBtn_${f.id}`);
        if (chip) chip.classList.toggle('active', phraseCatalogState.filter === f.id);
    });
}

window.togglePhraseCatalogCollapse = function() {
    phraseCatalogState.collapsed = !phraseCatalogState.collapsed;
    refreshPhraseCatalogUI();
};

window.setPhraseCatalogFilter = function(filterId) {
    phraseCatalogState.filter = filterId || 'all';
    if (phraseCatalogState.collapsed) phraseCatalogState.collapsed = false;
    refreshPhraseCatalogUI();
};

window.handlePhraseCatalogSearch = function(val) {
    phraseCatalogState.query = val || '';
    if (phraseCatalogState.collapsed) phraseCatalogState.collapsed = false;
    refreshPhraseCatalogUI();
};

function renderPhraseCatalogPanel() {
    const ctx = buildPhraseCatalogContext();
    const validIds = ctx.filters.map(f => f.id);
    const activeFilter = validIds.includes(phraseCatalogState.filter) ? phraseCatalogState.filter : 'all';

    const filtersHtml = ctx.filters.map(f => `
        <button type="button" id="catalogFilterBtn_${f.id}" class="filter-chip ${activeFilter === f.id ? 'active' : ''}" onclick="setPhraseCatalogFilter('${f.id}')">${escapeHtml(f.label)}</button>
    `).join('');

    return `
        <div id="phraseCatalogPanel" class="phrase-catalog-panel">
            <div class="phrase-catalog-header">
                <div class="phrase-catalog-title-group">
                    <span class="phrase-catalog-title">📚 ${escapeHtml(ctx.title)}</span>
                    <span class="badge badge-info">${ctx.doneCount}/${ctx.total}</span>
                    <div class="study-filter-group phrase-catalog-filters">
                        ${filtersHtml}
                    </div>
                </div>
                <div class="phrase-catalog-tools">
                    <input
                        type="search"
                        id="phraseCatalogSearchInput"
                        class="phrase-catalog-search"
                        placeholder="🔍 Tìm nhanh cụm / nghĩa..."
                        value="${escapeHtml(phraseCatalogState.query || '')}"
                        oninput="handlePhraseCatalogSearch(this.value)"
                    >
                    <button type="button" id="btnToggleCatalogCollapse" class="btn btn-ghost btn-sm" onclick="togglePhraseCatalogCollapse()">
                        ${phraseCatalogState.collapsed ? '▸ Mở danh sách' : '▾ Thu gọn'}
                    </button>
                </div>
            </div>
            <div id="phraseCatalogGrid" class="phrase-catalog-grid" style="${phraseCatalogState.collapsed ? 'display: none;' : ''}">
                ${renderPhraseCatalogGridHtml(ctx)}
            </div>
        </div>
    `;
}

function renderPart1Workspace(items) {
    const workspace = document.getElementById('phraseAiWorkspace');
    if (!workspace) return;

    if (items.length === 0) {
        workspace.innerHTML = renderEmptyPhraseStateHtml();
        return;
    }

    ensurePart1Session(items);
    const total = part1State.deck.length;

    const topBarHtml = `
        <div class="phrase-practice-topbar">
            <div class="phrase-stats-pills">
                <span class="p-stat-item">Câu ${Math.min(part1State.currentIndex + 1, total)} / ${total}</span>
                <span class="p-stat-item stat-ok">✅ ${part1State.correctCount}</span>
                <span class="p-stat-item stat-err">❌ ${part1State.wrongCount}</span>
                <span class="p-stat-item stat-streak">🔥 Chuỗi: ${part1State.streak}</span>
            </div>
            <div class="phrase-mode-controls">
                <div class="study-filter-group" title="Chọn chế độ ẩn từ luyện phản xạ">
                    <button class="filter-chip ${part1State.mode === 'random' ? 'active' : ''}" onclick="togglePart1Mode('random')" title="Ngẫu nhiên ẩn 1 từ bất kỳ hoặc 2-3 từ liên tiếp">🎲 Random</button>
                    <button class="filter-chip ${part1State.mode === 'single' ? 'active' : ''}" onclick="togglePart1Mode('single')" title="Luôn ẩn 1 từ khóa bất kỳ (đầu/giữa/cuối)">1 từ bất kỳ</button>
                    <button class="filter-chip ${part1State.mode === 'multi' ? 'active' : ''}" onclick="togglePart1Mode('multi')" title="Ẩn cụm 2-3 từ liên tiếp">Nhiều từ</button>
                    <button class="filter-chip ${part1State.mode === 'full' ? 'active' : ''}" onclick="togglePart1Mode('full')" title="Tự gõ toàn bộ cụm từ">Gõ cả cụm</button>
                </div>
                <button type="button" id="btnPart1HintToggle" class="filter-chip ${part1State.showFirstLetterHint ? 'active' : ''}" onclick="togglePart1Hint()" title="Bật/tắt gợi ý chữ cái đầu trong ô nhập">
                    ${part1State.showFirstLetterHint ? '💡 Chữ đầu: BẬT' : '💡 Chữ đầu: TẮT'}
                </button>
                <button class="btn btn-outline btn-sm" onclick="shufflePart1Deck()" title="Trộn ngẫu nhiên & tạo vị trí khuyết mới">🔀 Trộn</button>
                <button class="btn btn-ghost btn-sm" onclick="restartPart1()" title="Làm lại từ đầu">🔄 Làm lại</button>
            </div>
        </div>
    `;

    if (part1State.isCompleted) {
        const answeredTotal = part1State.correctCount + part1State.wrongCount;
        const pct = answeredTotal > 0 ? Math.round((part1State.correctCount / answeredTotal) * 100) : 0;
        const wrongListHtml = part1State.wrongItems.length > 0
            ? `
                <div class="part1-wrong-list">
                    <div class="flex-between" style="margin-bottom: 4px;">
                        <strong style="font-size: 13.5px; color: var(--danger);">Các cụm cần xem lại (${part1State.wrongItems.length}):</strong>
                        <button class="btn btn-outline btn-sm" onclick="starAllPart1Wrong()">⭐ Đánh dấu tất cả câu sai</button>
                    </div>
                    ${part1State.wrongItems.map(w => `
                        <div class="part1-wrong-item">
                            <div>
                                <strong style="color: var(--text-main);">${escapeHtml(w.eng)}</strong>${renderPatternBadgeHtml(w.pattern)}
                                <span style="color: var(--text-muted); margin-left: 8px;">— ${escapeHtml(w.vie)}</span>
                            </div>
                            <button class="btn btn-ghost btn-sm" data-phrase="${escapeHtml(w.eng)}" onclick="speakWord(this.getAttribute('data-phrase'), 'en-US')">🔊</button>
                        </div>
                    `).join('')}
                </div>
            `
            : `<p style="color: var(--success); font-weight: 600; margin: 14px 0;">🎉 Tuyệt vời! Bạn đã hoàn thành chuẩn 100% không sai cụm nào!</p>`;

        workspace.innerHTML = `
            ${topBarHtml}
            <div class="part1-summary-card">
                <div style="font-size: 42px; margin-bottom: 8px;">🏆</div>
                <h3 style="font-size: 20px; margin-bottom: 6px;">Hoàn thành Phần 1: Phản xạ Cụm từ!</h3>
                <p style="color: var(--text-muted); font-size: 14px;">
                    Chính xác: <strong style="color: var(--primary); font-size: 16px;">${pct}%</strong> • Chuỗi đúng cao nhất: <strong>🔥 ${part1State.bestStreak}</strong>
                </p>
                ${wrongListHtml}
                <div style="display: flex; justify-content: center; gap: 10px; flex-wrap: wrap; margin-top: 20px;">
                    ${part1State.wrongItems.length > 0 ? `<button class="btn btn-secondary" onclick="retryPart1WrongOnly()">🔁 Ôn lại ${part1State.wrongItems.length} cụm sai</button>` : ''}
                    <button class="btn btn-outline" onclick="restartPart1()">🔄 Luyện lại toàn bộ</button>
                    <button class="btn btn-primary" onclick="switchPhraseStage('part4')">✍️ Chuyển sang Phần 4: Đặt câu với AI &rarr;</button>
                </div>
            </div>
        `;
        return;
    }

    const card = part1State.deck[part1State.currentIndex];
    const progressPct = Math.round(((part1State.currentIndex + (part1State.status !== 'idle' ? 1 : 0)) / total) * 100);
    const isFullMode = part1State.mode === 'full';
    const prefixHtml = (!isFullMode && card.chunk)
        ? (card.chunk.isSingleWord
            ? (part1State.showFirstLetterHint && card.chunk.hintMask
                ? `<span class="part1-prefix-text" title="Gợi ý chữ cái đầu">${escapeHtml(card.chunk.hintMask)}</span>`
                : '')
            : (card.chunk.prefix ? `<span class="part1-prefix-text">${escapeHtml(card.chunk.prefix)}</span>` : ''))
        : '';
    const suffixHtml = (!isFullMode && card.chunk && !card.chunk.isSingleWord && card.chunk.suffix)
        ? `<span class="part1-suffix-text">${escapeHtml(card.chunk.suffix)}</span>`
        : '';

    const inputClass = part1State.status === 'correct'
        ? 'input-correct'
        : (part1State.status === 'wrong' ? 'input-wrong' : (part1State.status === 'revealed' ? 'input-revealed' : ''));

    const placeholderText = getPart1InputPlaceholder(card);
    const highlightedHtml = formatPart1HighlightedPhrase(card);

    let feedbackHtml = '';
    if (part1State.status === 'correct') {
        feedbackHtml = `
            <div class="part1-feedback-banner is-correct">
                <div>
                    ✅ <strong>Chính xác!</strong> Cụm hoàn chỉnh: <strong>${highlightedHtml}</strong>
                </div>
                <button id="part1NextBtn" class="btn btn-primary btn-sm" onclick="nextPart1Card()">Câu tiếp theo (Enter) &rarr;</button>
            </div>
        `;
    } else if (part1State.status === 'wrong') {
        feedbackHtml = `
            <div class="part1-feedback-banner is-wrong">
                <div>
                    ❌ <strong>Chưa đúng.</strong> Đáp án: <strong>${escapeHtml(isFullMode ? card.eng : card.chunk.targetBlank)}</strong>
                    <span style="opacity: 0.9;">(${highlightedHtml})</span>
                </div>
                <div style="display: flex; gap: 8px;">
                    <button class="btn btn-outline btn-sm" onclick="retryCurrentPart1Card()">Gõ lại</button>
                    <button id="part1NextBtn" class="btn btn-primary btn-sm" onclick="nextPart1Card()">Tiếp theo (Enter) &rarr;</button>
                </div>
            </div>
        `;
    } else if (part1State.status === 'revealed') {
        feedbackHtml = `
            <div class="part1-feedback-banner is-revealed">
                <div>
                    💡 <strong>Gợi ý đáp án:</strong> <strong>${highlightedHtml}</strong>
                </div>
                <button id="part1NextBtn" class="btn btn-primary btn-sm" onclick="nextPart1Card()">Tiếp theo (Enter) &rarr;</button>
            </div>
        `;
    }

    const blankBadgeText = isFullMode
        ? 'Gõ cả cụm'
        : `Ẩn ${card.chunk?.blankWordCount || 1} từ`;

    workspace.innerHTML = `
        ${topBarHtml}
        <div class="part1-reflex-card">
            <div class="part1-progress-track">
                <div class="part1-progress-fill" style="width: ${progressPct}%;"></div>
            </div>

            <div class="part1-card-header">
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                    <span class="badge badge-info">Câu ${part1State.currentIndex + 1}/${total}</span>
                    ${card.type ? `<span class="type-badge">${escapeHtml(card.type)}</span>` : ''}
                    <span class="badge part1-blank-mode-badge">${blankBadgeText}</span>
                </div>
                <div style="display: flex; align-items: center; gap: 6px;">
                    ${!isFullMode && !card.chunk?.isSingleWord ? `<button type="button" class="btn btn-ghost btn-sm" onclick="rerollPart1Card()" title="Đổi ngẫu nhiên vị trí ẩn từ cho câu này">🎲 Đổi chỗ ẩn</button>` : ''}
                    <button type="button" id="part1CardStarBtn" class="btn btn-ghost btn-sm ${card.starred ? 'active' : ''}" onclick="togglePhraseItemStar(${card.wordIndex}, event)" title="Đánh dấu cần ôn (Alt+S)">
                        ${card.starred ? '⭐ Đã đánh dấu' : '☆ Đánh dấu ôn'}
                    </button>
                </div>
            </div>

            <div class="part1-meaning-box">
                <div class="part1-meaning-label">Nghĩa tiếng Việt</div>
                <div class="part1-meaning-text">${escapeHtml(card.vie || '(Chưa có nghĩa)')}</div>
            </div>

            <div class="part1-prompt-row">
                ${prefixHtml}
                <input
                    type="text"
                    id="part1ReflexInput"
                    class="part1-reflex-input ${inputClass}"
                    placeholder="${escapeHtml(placeholderText)}"
                    value="${escapeHtml(part1State.userInput)}"
                    oninput="handlePart1Input(this.value)"
                    onkeydown="handlePart1Keydown(event)"
                    autocomplete="off"
                    autocapitalize="off"
                    spellcheck="false"
                >
                ${suffixHtml}
                ${renderPatternBadgeHtml(card.pattern, 'is-part1')}
                <button type="button" class="btn btn-outline btn-sm" data-phrase="${escapeHtml(card.eng)}" onclick="speakWord(this.getAttribute('data-phrase'), 'en-US')" title="Nghe phát âm (Tab)">
                    🔊 Nghe
                </button>
            </div>

            ${feedbackHtml}

            <div class="part1-actions-footer">
                <div class="part1-shortcuts-hint">
                    <span><kbd>Enter</kbd> Kiểm tra / Tiếp</span>
                    <span>•</span>
                    <span><kbd>F2</kbd> Đáp án</span>
                    <span>•</span>
                    <span><kbd>Tab</kbd> Phát âm</span>
                    <span>•</span>
                    <span><kbd>Alt+S</kbd> Đánh dấu ⭐</span>
                </div>
                <div style="display: flex; gap: 8px;">
                    <button type="button" class="btn btn-ghost btn-sm" onclick="revealPart1Answer()">💡 Xem đáp án</button>
                    <button type="button" class="btn btn-primary btn-sm" onclick="submitPart1Answer()">
                        ${part1State.status === 'idle' ? 'Kiểm tra (Enter)' : 'Câu tiếp theo &rarr;'}
                    </button>
                </div>
            </div>
        </div>

        ${renderPhraseCatalogPanel()}
    `;
}

// ==========================================================================
// PART 4 ENGINE: FREE SENTENCE WRITING + AI GRADER (Dau TOEIC STYLE)
// ==========================================================================

function getPart4StorageKey(index) {
    if (index === 'starred_phrase_hub') return 'vocabmaster_part4_starred_phrase_hub';
    if (index === 'starred_hub') return 'vocabmaster_part4_starred_hub';
    const set = appData[index];
    if (set && set.title) {
        const safeTitle = (set.title || '').replace(/[^a-zA-Z0-9_\u00C0-\u024F\u1E00-\u1EFF]/g, '_').slice(0, 40);
        return `vocabmaster_part4_${index}_${safeTitle}`;
    }
    return `vocabmaster_part4_${index}`;
}

function loadPart4History(index) {
    try {
        const raw = localStorage.getItem(getPart4StorageKey(index));
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
        return {};
    }
}

function savePart4Entry(index, phraseEng, entry) {
    const history = loadPart4History(index);
    const key = normalizePhraseInput(phraseEng);
    if (!key) return;
    history[key] = entry;
    try {
        localStorage.setItem(getPart4StorageKey(index), JSON.stringify(history));
    } catch (e) {
        console.warn('Could not save Part 4 history:', e);
    }
}

function checkTargetPhrasePresence(sentence, targetEng) {
    const cleanSent = normalizePhraseInput(sentence);
    const cleanTarget = normalizePhraseInput(targetEng);
    if (!cleanSent || !cleanTarget) return false;
    if (cleanSent.includes(cleanTarget)) return true;

    // Flexible stem matching for conjugated verbs (e.g. get -> got, comply -> complied)
    const targetWords = cleanTarget.split(/\s+/).filter(w => w.length >= 2);
    if (targetWords.length === 0) return false;
    const sentWords = cleanSent.split(/\s+/);

    const matchedCount = targetWords.filter(tw => {
        const stem = tw.length >= 4 ? tw.slice(0, 4) : tw;
        return sentWords.some(sw => sw.startsWith(stem) || (tw.length <= 3 && sw === tw));
    }).length;

    return matchedCount === targetWords.length;
}

function ensurePart4Session(items) {
    const contextKey = `${currentSetIndex}::${currentPhraseFilter}`;
    if (part4State.contextKey !== contextKey) {
        part4State.contextKey = contextKey;
        part4State.currentIndex = 0;
        part4State.error = null;
        part4State.isGrading = false;
        const first = items[0];
        if (first) {
            const history = loadPart4History(currentSetIndex);
            const saved = history[normalizePhraseInput(first.eng)];
            part4State.draftText = saved ? saved.userSentence : '';
        } else {
            part4State.draftText = '';
        }
    }
    if (items.length > 0 && part4State.currentIndex >= items.length) {
        part4State.currentIndex = 0;
    }
}

window.selectPart4Phrase = function(idx) {
    const items = getFilteredPhraseItems();
    if (idx < 0 || idx >= items.length) return;
    part4State.currentIndex = idx;
    part4State.error = null;
    part4State.errorStatus = null;
    part4State.isGrading = false;
    const history = loadPart4History(currentSetIndex);
    const saved = history[normalizePhraseInput(items[idx].eng)];
    part4State.draftText = saved ? saved.userSentence : '';
    renderPart4Workspace(items);
    document.getElementById('phraseAiWorkspace')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    setTimeout(() => document.getElementById('part4SentenceInput')?.focus(), 30);
};

window.prevPart4Phrase = function() {
    const items = getFilteredPhraseItems();
    if (items.length === 0) return;
    const nextIdx = part4State.currentIndex > 0 ? part4State.currentIndex - 1 : items.length - 1;
    selectPart4Phrase(nextIdx);
};

window.nextPart4Phrase = function() {
    const items = getFilteredPhraseItems();
    if (items.length === 0) return;
    const nextIdx = (part4State.currentIndex + 1) % items.length;
    selectPart4Phrase(nextIdx);
};

window.randomPart4Phrase = function() {
    const items = getFilteredPhraseItems();
    if (items.length <= 1) return;
    let randIdx = Math.floor(Math.random() * items.length);
    if (randIdx === part4State.currentIndex) {
        randIdx = (randIdx + 1) % items.length;
    }
    selectPart4Phrase(randIdx);
};

window.clearPart4Draft = function() {
    part4State.draftText = '';
    part4State.error = null;
    const ta = document.getElementById('part4SentenceInput');
    if (ta) {
        ta.value = '';
        ta.focus();
        handlePart4DraftInput('');
    }
};

window.handlePart4DraftInput = function(val) {
    part4State.draftText = val;
    const items = getFilteredPhraseItems();
    const targetItem = items[part4State.currentIndex];
    const wordCount = val.trim() ? val.trim().split(/\s+/).length : 0;

    const countEl = document.getElementById('part4WordCount');
    if (countEl) countEl.textContent = `${wordCount} từ`;

    const matchEl = document.getElementById('part4PhraseMatchPill');
    if (matchEl && targetItem) {
        const matched = checkTargetPhrasePresence(val, targetItem.eng);
        matchEl.className = `phrase-match-pill ${matched ? 'matched' : 'pending'}`;
        matchEl.textContent = matched
            ? `✓ Đã chứa từ khóa "${targetItem.eng}"`
            : `Hãy dùng cụm "${targetItem.eng}" trong câu`;
    }
};

window.handlePart4Keydown = function(event) {
    if (!event) return;
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        submitPart4Grading();
    }
};

window.submitPart4Grading = async function() {
    if (part4State.isGrading) return;

    const items = getFilteredPhraseItems();
    const targetItem = items[part4State.currentIndex];
    if (!targetItem) return;

    const { hasKey } = getGeminiSettings();
    if (!hasKey) {
        showToast('🔑 Vui lòng nhập Gemini API Key trước để AI chấm câu!');
        openAiSettingsModal();
        return;
    }

    const ta = document.getElementById('part4SentenceInput');
    const sentence = (ta ? ta.value : part4State.draftText || '').trim();
    part4State.draftText = sentence;

    if (!sentence) {
        showToast('✍️ Hãy viết một câu tiếng Anh trước khi bấm chấm điểm!');
        if (ta) ta.focus();
        return;
    }

    if (sentence.split(/\s+/).length < 3) {
        showToast('💡 Câu hơi ngắn — hãy viết một câu hoàn chỉnh (ít nhất 3 từ) để AI đánh giá chính xác.');
        if (ta) ta.focus();
        return;
    }

    part4State.isGrading = true;
    part4State.error = null;
    part4State.errorStatus = null;
    renderPart4Workspace(items);

    const systemInstruction = `You are a friendly, expert TOEIC Writing & English grammar tutor for Vietnamese learners.
Evaluate the learner's English sentence for accuracy, proper usage of the target phrase/collocation (including any specified following grammatical pattern such as "+ V", "+ Ving", "+ to V", "+ N", etc.), naturalness in business/TOEIC or everyday context, and coherence.
Respond strictly in JSON matching the requested schema.
For "corrected_sentence": preserve the learner's meaning and make only necessary grammatical/lexical fixes (or return the exact same string if completely accurate).
Write "verdict", all error "reason" fields, and "overall_explanation_vi" in clear, natural Vietnamese.`;

    const patternNote = targetItem.pattern
        ? `\nExpected following pattern / structure: "${targetItem.pattern}" (verify carefully that the words following "${targetItem.eng}" match this grammatical form)`
        : '';

    const prompt = `Target English phrase: "${targetItem.eng}" (${targetItem.type || 'phrase'})${patternNote}
Vietnamese meaning: "${targetItem.vie}"
Learner's sentence: "${sentence}"

Grade this sentence on a 0-5 scale (0.5 increments), estimate TOEIC Writing band (0-200 scale formatted like "140-160"), check if the target phrase (and its expected following pattern, if specified) was properly used, explain any mistakes concisely in Vietnamese, and provide 1-2 natural native/TOEIC-level rephrases.`;

    try {
        const res = await callGeminiInteraction({
            input: prompt,
            systemInstruction,
            responseSchema: PART4_GRADING_SCHEMA,
            thinkingLevel: 'low',
            timeoutMs: 22000,
            maxRetries: 1,
            allowFallback: true,
            onStatusUpdate: (info) => {
                const subEl = document.getElementById('part4LoadingSubtext');
                if (!subEl || !info) return;
                if (info.phase === 'retry') {
                    const mLabel = GEMINI_MODEL_LABELS[info.model] || info.model;
                    subEl.textContent = `⏳ ${mLabel} đang bận (${info.status || '...'}), hệ thống đang tự động thử lại lần ${info.attempt}...`;
                } else if (info.phase === 'fallback') {
                    const fromLabel = GEMINI_MODEL_LABELS[info.fromModel] || info.fromModel;
                    const toLabel = GEMINI_MODEL_LABELS[info.toModel] || info.toModel;
                    subEl.textContent = `⚡ ${fromLabel} đang quá tải (${info.status || 503}) — tự động chuyển sang ${toLabel} để chấm ngay cho bạn...`;
                }
            }
        });

        const parsed = res.parsedJson || safeParseAiJson(res.text);
        if (!parsed || typeof parsed !== 'object') {
            throw new Error('AI trả về định dạng chưa hợp lệ. Vui lòng bấm chấm lại.');
        }

        savePart4Entry(currentSetIndex, targetItem.eng, {
            userSentence: sentence,
            feedback: parsed,
            model: res.model,
            fallbackFrom: res.fallbackFrom || null,
            latencyMs: res.latencyMs,
            updatedAt: Date.now()
        });

        part4State.isGrading = false;
        part4State.lastGradedAt = Date.now();
        renderPart4Workspace(items);

        if (res.fallbackFrom && res.fallbackFrom !== res.model) {
            const fromLabel = GEMINI_MODEL_LABELS[res.fallbackFrom] || res.fallbackFrom;
            const toLabel = GEMINI_MODEL_LABELS[res.model] || res.model;
            showToast(`⚡ ${fromLabel} đang quá tải — đã tự động chấm bằng ${toLabel}!`);
        }
    } catch (err) {
        part4State.isGrading = false;
        part4State.error = err.message || 'Lỗi không xác định khi kết nối Gemini AI.';
        part4State.errorStatus = err.status || null;
        renderPart4Workspace(items);
    }
};

window.switchPart4ModelAndRetry = function(modelId) {
    const { apiKey } = getGeminiSettings();
    const targetModel = normalizeGeminiModel(modelId);
    saveGeminiSettings(apiKey, targetModel);
    showToast(`⚡ Đã chuyển sang ${GEMINI_MODEL_LABELS[targetModel] || targetModel} — đang chấm lại...`);
    return submitPart4Grading();
};

function renderPart4Workspace(items) {
    const workspace = document.getElementById('phraseAiWorkspace');
    if (!workspace) return;

    if (items.length === 0) {
        workspace.innerHTML = renderEmptyPhraseStateHtml();
        return;
    }

    ensurePart4Session(items);
    const total = items.length;
    const targetItem = items[part4State.currentIndex];
    const history = loadPart4History(currentSetIndex);
    const gradedCount = items.filter(it => Boolean(history[normalizePhraseInput(it.eng)])).length;
    const savedEntry = history[normalizePhraseInput(targetItem.eng)] || null;

    const { hasKey, modelLabel } = getGeminiSettings();
    const wordCount = part4State.draftText.trim() ? part4State.draftText.trim().split(/\s+/).length : 0;
    const isMatched = checkTargetPhrasePresence(part4State.draftText, targetItem.eng);

    const topBarHtml = `
        <div class="phrase-practice-topbar">
            <div class="phrase-stats-pills">
                <span class="p-stat-item">Cụm ${part4State.currentIndex + 1} / ${total}</span>
                <span class="p-stat-item stat-ok">✅ Đã luyện: ${gradedCount}/${total}</span>
            </div>
            <div class="phrase-mode-controls">
                <button class="btn btn-outline btn-sm" onclick="prevPart4Phrase()" title="Cụm trước">◀ Trước</button>
                <button class="btn btn-outline btn-sm" onclick="randomPart4Phrase()" title="Chọn ngẫu nhiên 1 cụm">🎲 Ngẫu nhiên</button>
                <button class="btn btn-outline btn-sm" onclick="nextPart4Phrase()" title="Cụm tiếp theo">Tiếp ▶</button>
            </div>
        </div>
    `;

    let rightPaneHtml = '';
    if (part4State.isGrading) {
        rightPaneHtml = `
            <div class="ai-loading-card">
                <div class="ai-spinner"></div>
                <strong style="color: var(--text-main); font-size: 15px;">✨ Gemini AI đang chấm bài của bạn...</strong>
                <p id="part4LoadingSubtext" style="font-size: 13px; margin-top: 6px;">Đang kiểm tra ngữ pháp, độ tự nhiên và đối chiếu với chuẩn TOEIC Writing (${escapeHtml(modelLabel)}).</p>
            </div>
        `;
    } else if (part4State.error) {
        const isCapacityErr = part4State.errorStatus === 429 || part4State.errorStatus >= 500 || (part4State.error && (part4State.error.includes('503') || part4State.error.includes('quá tải')));
        rightPaneHtml = `
            <div class="ai-feedback-preview-card" style="border-color: rgba(239, 68, 68, 0.45);">
                <div class="ai-feedback-header">
                    <strong style="color: var(--danger);">${isCapacityErr ? '⏳ Máy chủ AI đang cao điểm' : '❌ Không thể chấm bài lúc này'}</strong>
                    <button class="btn btn-outline btn-sm" onclick="openAiSettingsModal()">${isCapacityErr ? '⚙️ Đổi Model' : '⚙️ Kiểm tra AI Key'}</button>
                </div>
                <p style="font-size: 13.5px; color: var(--text-muted); line-height: 1.55;">${escapeHtml(part4State.error)}</p>
                <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                    <button class="btn btn-primary btn-sm" onclick="submitPart4Grading()">🔄 Thử chấm lại</button>
                    ${isCapacityErr ? `<button class="btn btn-secondary btn-sm" onclick="switchPart4ModelAndRetry('gemini-3.5-flash-lite')">⚡ Đổi sang Gemini 3.5 Flash-Lite &amp; Chấm lại</button>` : ''}
                </div>
            </div>
        `;
    } else if (savedEntry && savedEntry.feedback) {
        rightPaneHtml = renderAiFeedbackCard(savedEntry.feedback, savedEntry.userSentence, {
            model: savedEntry.model,
            fallbackFrom: savedEntry.fallbackFrom || null,
            latencyMs: savedEntry.latencyMs
        });
    } else {
        rightPaneHtml = `
            <div class="ai-feedback-preview-card">
                <div class="ai-feedback-header">
                    <div>
                        <strong style="font-size: 14px; color: var(--text-main);">📋 Khu vực AI Nhận xét (Chuẩn Đậu TOEIC)</strong>
                        <div style="font-size: 12px; color: var(--text-muted);">Viết câu ở khung bên trái rồi bấm chấm để nhận đánh giá chi tiết</div>
                    </div>
                    <span class="badge badge-info">4 tiêu chí</span>
                </div>
                <div class="ai-explain-box">
                    <div class="ai-box-label">🎯 AI sẽ chấm câu của bạn dựa trên:</div>
                    <div style="color: var(--text-muted); line-height: 1.65;">
                        1. <strong>Ngữ pháp (Grammar):</strong> Chia thì, giới từ, mạo từ, cấu trúc câu.<br>
                        2. <strong>Từ vựng (Vocabulary):</strong> Dùng đúng collocation mục tiêu chưa.<br>
                        3. <strong>Độ tự nhiên (Naturalness):</strong> Câu có giống người bản xứ / TOEIC công sở.<br>
                        4. <strong>Mạch lạc (Coherence):</strong> Ý nghĩa rõ ràng, hợp ngữ cảnh.
                    </div>
                </div>
            </div>
        `;
    }

    workspace.innerHTML = `
        ${topBarHtml}
        <div class="part4-studio-grid">
            <!-- Left: Writing Editor -->
            <div class="part4-editor-card">
                <div class="part4-target-box">
                    <div class="part4-target-word-row">
                        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                            <span class="part4-target-eng">${escapeHtml(targetItem.eng)}</span>
                            ${renderPatternBadgeHtml(targetItem.pattern, 'is-part4')}
                            ${targetItem.type ? `<span class="type-badge">${escapeHtml(targetItem.type)}</span>` : ''}
                        </div>
                        <div style="display: flex; gap: 6px;">
                            <button type="button" class="btn btn-ghost btn-sm" data-phrase="${escapeHtml(targetItem.eng)}" onclick="speakWord(this.getAttribute('data-phrase'), 'en-US')" title="Nghe phát âm cụm từ">🔊</button>
                            <button type="button" class="btn btn-ghost btn-sm ${targetItem.starred ? 'active' : ''}" onclick="togglePhraseItemStar(${targetItem.wordIndex}, event)" title="Đánh dấu cần ôn">${targetItem.starred ? '⭐' : '☆'}</button>
                        </div>
                    </div>
                    <div class="part4-target-vie">Nghĩa: <strong>${escapeHtml(targetItem.vie || '(Chưa có nghĩa)')}</strong></div>
                </div>

                ${!hasKey ? `
                    <div style="padding: 10px 12px; border-radius: 8px; background: var(--warning-bg); border: 1px solid rgba(245, 158, 11, 0.35); margin-bottom: 12px; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
                        <span style="font-size: 12.5px; color: var(--warning);">🔑 Cần nhập Gemini API Key để chấm điểm câu viết.</span>
                        <button type="button" class="btn btn-primary btn-sm" onclick="openAiSettingsModal()">Nhập Key</button>
                    </div>
                ` : ''}

                <label for="part4SentenceInput" style="font-size: 13px; font-weight: 600; color: var(--text-main); display: block; margin-bottom: 6px;">
                    ✍️ Đặt 1 câu tiếng Anh có chứa cụm từ trên:
                </label>
                <textarea
                    id="part4SentenceInput"
                    class="part4-textarea"
                    placeholder="Ví dụ: Write a natural sentence using &quot;${escapeHtml(targetItem.eng)}&quot;... (Ctrl+Enter để chấm ngay)"
                    oninput="handlePart4DraftInput(this.value)"
                    onkeydown="handlePart4Keydown(event)"
                    ${part4State.isGrading ? 'disabled' : ''}
                >${escapeHtml(part4State.draftText)}</textarea>

                <div class="part4-live-meta">
                    <span id="part4PhraseMatchPill" class="phrase-match-pill ${isMatched ? 'matched' : 'pending'}">
                        ${isMatched ? `✓ Đã chứa từ khóa "${escapeHtml(targetItem.eng)}"` : `Hãy dùng cụm "${escapeHtml(targetItem.eng)}" trong câu`}
                    </span>
                    <span id="part4WordCount" style="color: var(--text-muted);">${wordCount} từ</span>
                </div>

                <div class="part4-submit-row">
                    <div style="display: flex; gap: 8px;">
                        <button type="button" class="btn btn-ghost btn-sm" onclick="clearPart4Draft()" ${part4State.isGrading ? 'disabled' : ''}>🧹 Xóa nháp</button>
                        <button type="button" class="btn btn-outline btn-sm" onclick="nextPart4Phrase()" ${part4State.isGrading ? 'disabled' : ''}>Cụm tiếp &rarr;</button>
                    </div>
                    <button type="button" id="btnSubmitPart4AI" class="btn btn-primary" onclick="submitPart4Grading()" ${part4State.isGrading ? 'disabled' : ''}>
                        ${part4State.isGrading ? '⏳ AI đang chấm bài...' : '✨ AI Chấm & Nhận xét (Ctrl+Enter)'}
                    </button>
                </div>
            </div>

            <!-- Right: AI Feedback Card -->
            <div id="part4FeedbackPane">
                ${rightPaneHtml}
            </div>
        </div>

        ${renderPhraseCatalogPanel()}
    `;
}

// ==========================================================================
// PART 2 ENGINE: CONTEXTUAL CLOZE TEST (AI GENERATED + CACHED)
// ==========================================================================

function buildPart2FullSentence(ex, overrideAnswer = null) {
    if (!ex) return '';
    const mid = (overrideAnswer !== null ? String(overrideAnswer) : String(ex.expectedAnswer || '')).trim();
    return [ex.sentenceBefore, mid, ex.sentenceAfter]
        .map(s => (s || '').trim())
        .filter(Boolean)
        .join(' ')
        .replace(/\s+([,.;:!?])/g, '$1')
        .trim();
}

function buildPart2Deck(items, forceReset = false, customDeck = null) {
    let deck = Array.isArray(customDeck) ? customDeck.slice() : (items || []).slice();
    if (!customDeck && part2State.shuffled) {
        for (let i = deck.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [deck[i], deck[j]] = [deck[j], deck[i]];
        }
    }

    let nextIdx = part2State.currentIndex;
    if (forceReset || nextIdx < 0 || nextIdx >= deck.length) {
        const firstReady = deck.findIndex(it => Boolean(getPhraseAiCachedExercise(currentSetIndex, 'part2', it.eng)));
        nextIdx = firstReady >= 0 ? firstReady : 0;
    }

    part2State.deck = deck;
    part2State.currentIndex = nextIdx;
    part2State.error = null;
    part2State.errorStatus = null;
    part2State.isCheckingAi = false;
    part2State.showTargetHint = false;

    const activeCard = deck[nextIdx];
    const savedAtt = activeCard ? getPhraseAiAttempt(currentSetIndex, 'part2', activeCard.eng) : null;
    part2State.userInput = savedAtt ? (savedAtt.userInput || '') : '';
    part2State.status = savedAtt ? (savedAtt.status || 'idle') : 'idle';
}

function ensurePart2Session(items, forceReset = false) {
    const contextKey = `${currentSetIndex}::${currentPhraseFilter}::${items.map(i => `${i.wordIndex}:${i.eng}:${i.pattern || ''}:${i.vie}`).join('|')}`;
    if (!forceReset && part2State.contextKey === contextKey && part2State.deck.length > 0) {
        if (part2State.currentIndex >= part2State.deck.length) part2State.currentIndex = 0;
        return;
    }
    part2State.contextKey = contextKey;
    buildPart2Deck(items, true);
}

window.jumpToPart2Card = function(idx) {
    const items = getFilteredPhraseItems();
    ensurePart2Session(items);
    const deck = part2State.deck || [];
    if (idx < 0 || idx >= deck.length) return;
    part2State.currentIndex = idx;
    part2State.error = null;
    part2State.errorStatus = null;
    part2State.isCheckingAi = false;
    part2State.showTargetHint = false;

    const card = deck[idx];
    const savedAtt = card ? getPhraseAiAttempt(currentSetIndex, 'part2', card.eng) : null;
    part2State.userInput = savedAtt ? (savedAtt.userInput || '') : '';
    part2State.status = savedAtt ? (savedAtt.status || 'idle') : 'idle';

    renderPhraseAIWorkspace();
    document.getElementById('phraseAiWorkspace')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    setTimeout(() => document.getElementById('part2ClozeInput')?.focus?.(), 20);
};

window.prevPart2Card = function() {
    const len = part2State.deck.length;
    if (len === 0) return;
    jumpToPart2Card(part2State.currentIndex > 0 ? part2State.currentIndex - 1 : len - 1);
};

window.nextPart2Card = function() {
    const len = part2State.deck.length;
    if (len === 0) return;
    jumpToPart2Card((part2State.currentIndex + 1) % len);
};

window.randomPart2Card = function() {
    const len = part2State.deck.length;
    if (len <= 1) return;
    let randIdx = Math.floor(Math.random() * len);
    if (randIdx === part2State.currentIndex) randIdx = (randIdx + 1) % len;
    jumpToPart2Card(randIdx);
};

window.togglePart2Shuffle = function() {
    part2State.shuffled = !part2State.shuffled;
    const items = getFilteredPhraseItems();
    buildPart2Deck(items, true);
    renderPhraseAIWorkspace();
    showToast(part2State.shuffled ? '🔀 Đã bật chế độ trộn thứ tự câu Part 2.' : '📋 Đã sắp xếp lại theo thứ tự gốc.');
};

window.togglePart2ViTranslation = function() {
    part2State.showViTranslation = !part2State.showViTranslation;
    renderPhraseAIWorkspace();
};

window.togglePart2TargetHint = function() {
    part2State.showTargetHint = !part2State.showTargetHint;
    renderPhraseAIWorkspace();
};

window.resetPart2Session = function() {
    clearPhraseAiAttempts(currentSetIndex, 'part2');
    const items = getFilteredPhraseItems();
    buildPart2Deck(items, true);
    renderPhraseAIWorkspace();
    showToast('🔄 Đã đặt lại trạng thái làm bài Phần 2 (dữ liệu câu AI Cache vẫn giữ nguyên).');
    setTimeout(() => document.getElementById('part2ClozeInput')?.focus?.(), 20);
};

window.handlePart2Input = function(val) {
    part2State.userInput = val;
    if (part2State.status !== 'idle') {
        part2State.status = 'idle';
    }
};

window.handlePart2Keydown = function(event) {
    if (!event) return;
    const card = part2State.deck[part2State.currentIndex];
    const ex = card ? getPhraseAiCachedExercise(currentSetIndex, 'part2', card.eng) : null;

    if (event.key === 'Enter') {
        event.preventDefault();
        submitPart2Answer();
    } else if (event.key === 'F2') {
        event.preventDefault();
        revealPart2Answer();
    } else if (event.key === 'Tab') {
        event.preventDefault();
        const speakTxt = ex ? buildPart2FullSentence(ex) : card?.eng;
        if (speakTxt) speakWord(speakTxt, 'en-US');
    } else if (event.altKey && (event.key === 's' || event.key === 'S')) {
        event.preventDefault();
        if (card) {
            togglePhraseStudyStar(card.wordIndex, () => {
                renderPhraseAIBanner();
                renderPhraseAIWorkspace();
            });
        }
    }
};

window.revealPart2Answer = function() {
    const card = part2State.deck[part2State.currentIndex];
    if (!card) return;
    const ex = getPhraseAiCachedExercise(currentSetIndex, 'part2', card.eng);
    if (!ex) return;

    part2State.status = 'revealed';
    part2State.error = null;
    savePhraseAiAttempt(currentSetIndex, 'part2', card.eng, {
        userInput: part2State.userInput || '',
        status: 'revealed',
        feedback: null,
        model: null,
        fallbackFrom: null,
        latencyMs: 0
    });

    const fullSent = buildPart2FullSentence(ex);
    if (fullSent && isAutoSpeakEnabled) {
        speakWord(fullSent, 'en-US');
    }
    renderPhraseAIWorkspace();
    setTimeout(() => document.getElementById('part2NextBtn')?.focus?.(), 20);
};

async function evaluatePart2WithAI(card, ex, rawVal) {
    const { hasKey } = getGeminiSettings();
    if (!hasKey) return false;

    part2State.isCheckingAi = true;
    part2State.error = null;
    part2State.errorStatus = null;
    renderPhraseAIWorkspace();

    const userFullSent = buildPart2FullSentence(ex, rawVal);
    const patternNote = card.pattern ? `\nExpected following pattern: "${card.pattern}"` : '';

    const systemInstruction = `You are a friendly, precise TOEIC & English grammar tutor for Vietnamese learners.
A learner filled a contextual blank in a sentence. Decide whether their fill is grammatically, tense-wise, and semantically acceptable ("is_correct": true or false) while reflecting the target phrase "${card.eng}".
Be fair: if the learner wrote a natural valid inflection or replaced a [N] noun slot sensibly matching the context, mark is_correct = true and praise them. If tense, agreement, preposition, or collocation is wrong, mark is_correct = false and explain concisely in Vietnamese.
Respond strictly in JSON matching the requested schema. Write verdict, error reasons, and overall_explanation_vi in natural Vietnamese.`;

    const prompt = `Target phrase: "${card.eng}" (meaning: "${card.vie}")${patternNote}
Sentence template: "${ex.sentenceBefore} ____ ${ex.sentenceAfter}"
Vietnamese sentence meaning: "${ex.sentenceVi}"
Standard expected answer for the blank: "${ex.expectedAnswer}"
Learner filled the blank with: "${rawVal}"
Complete sentence with learner answer: "${userFullSent}"`;

    try {
        const res = await callGeminiInteraction({
            input: prompt,
            systemInstruction,
            responseSchema: PART2_CHECK_SCHEMA,
            thinkingLevel: 'low',
            timeoutMs: 22000,
            maxRetries: 1,
            allowFallback: true,
            onStatusUpdate: (info) => {
                const subEl = document.getElementById('part2LoadingSubtext');
                if (!subEl || !info) return;
                if (info.phase === 'retry') {
                    const mLabel = GEMINI_MODEL_LABELS[info.model] || info.model;
                    subEl.textContent = `⏳ ${mLabel} đang bận, thử lại lần ${info.attempt}...`;
                } else if (info.phase === 'fallback') {
                    const fromLabel = GEMINI_MODEL_LABELS[info.fromModel] || info.fromModel;
                    const toLabel = GEMINI_MODEL_LABELS[info.toModel] || info.toModel;
                    subEl.textContent = `⚡ ${fromLabel} quá tải — tự chuyển sang ${toLabel}...`;
                }
            }
        });

        const parsed = res.parsedJson || safeParseAiJson(res.text);
        if (!parsed || typeof parsed !== 'object') {
            throw new Error('AI trả về định dạng chưa hợp lệ.');
        }

        const isCorrect = Boolean(parsed.is_correct);
        const finalStatus = isCorrect ? 'correct' : 'wrong';

        savePhraseAiAttempt(currentSetIndex, 'part2', card.eng, {
            userInput: rawVal,
            status: finalStatus,
            feedback: parsed,
            model: res.model,
            fallbackFrom: res.fallbackFrom || null,
            latencyMs: res.latencyMs
        });

        part2State.isCheckingAi = false;
        part2State.status = finalStatus;
        renderPhraseAIWorkspace();

        if (isCorrect && isAutoSpeakEnabled) {
            speakWord(userFullSent, 'en-US');
        }
        if (res.fallbackFrom && res.fallbackFrom !== res.model) {
            const fromLabel = GEMINI_MODEL_LABELS[res.fallbackFrom] || res.fallbackFrom;
            const toLabel = GEMINI_MODEL_LABELS[res.model] || res.model;
            showToast(`⚡ ${fromLabel} quá tải — AI đã chấm bằng ${toLabel}!`);
        }
        setTimeout(() => document.getElementById('part2NextBtn')?.focus?.(), 20);
        return true;
    } catch (err) {
        part2State.isCheckingAi = false;
        part2State.status = 'wrong';
        part2State.error = err.message || 'Lỗi khi gọi Gemini AI chấm Part 2.';
        part2State.errorStatus = err.status || null;
        renderPhraseAIWorkspace();
        return false;
    }
}

window.submitPart2Answer = async function(forceAi = false) {
    if (part2State.isCheckingAi || part2State.isGenerating) return;
    const card = part2State.deck[part2State.currentIndex];
    if (!card) return;
    const ex = getPhraseAiCachedExercise(currentSetIndex, 'part2', card.eng);
    if (!ex) return;

    if (!forceAi && part2State.status !== 'idle') {
        nextPart2Card();
        return;
    }

    const inputEl = document.getElementById('part2ClozeInput');
    const rawVal = String(inputEl ? inputEl.value : part2State.userInput || '').trim();
    const normUser = normalizePhraseInput(rawVal);

    if (!normUser) {
        showToast('✍️ Hãy điền cụm từ vào chỗ trống trước khi kiểm tra (hoặc nhấn F2 xem đáp án).');
        if (inputEl) inputEl.focus?.();
        return;
    }

    part2State.userInput = rawVal;
    const validSet = new Set(
        [ex.expectedAnswer, ...(ex.acceptableAnswers || [])]
            .map(normalizePhraseInput)
            .filter(Boolean)
    );

    if (!forceAi && validSet.has(normUser)) {
        part2State.status = 'correct';
        part2State.error = null;
        savePhraseAiAttempt(currentSetIndex, 'part2', card.eng, {
            userInput: rawVal,
            status: 'correct',
            feedback: null,
            model: null,
            fallbackFrom: null,
            latencyMs: 0
        });
        const fullSent = buildPart2FullSentence(ex);
        if (fullSent && isAutoSpeakEnabled) {
            speakWord(fullSent, 'en-US');
        }
        renderPhraseAIWorkspace();
        setTimeout(() => document.getElementById('part2NextBtn')?.focus?.(), 20);
        return;
    }

    const { hasKey } = getGeminiSettings();
    if (hasKey) {
        await evaluatePart2WithAI(card, ex, rawVal);
    } else {
        if (forceAi) {
            showToast('🔑 Vui lòng nhập Gemini API Key để AI chấm biến thể ngữ pháp!');
            openAiSettingsModal();
            return;
        }
        part2State.status = 'wrong';
        part2State.error = null;
        savePhraseAiAttempt(currentSetIndex, 'part2', card.eng, {
            userInput: rawVal,
            status: 'wrong',
            feedback: null,
            model: null,
            fallbackFrom: null,
            latencyMs: 0
        });
        renderPhraseAIWorkspace();
        setTimeout(() => document.getElementById('part2NextBtn')?.focus?.(), 20);
    }
};

window.switchPart2CheckModelAndRetry = function(modelId) {
    const { apiKey } = getGeminiSettings();
    const targetModel = normalizeGeminiModel(modelId);
    saveGeminiSettings(apiKey, targetModel);
    showToast(`⚡ Đã chuyển sang ${GEMINI_MODEL_LABELS[targetModel] || targetModel} — đang kiểm tra lại...`);
    return submitPart2Answer(true);
};

function renderPart2Workspace(items) {
    const workspace = document.getElementById('phraseAiWorkspace');
    if (!workspace) return;

    if (items.length === 0) {
        workspace.innerHTML = renderEmptyPhraseStateHtml();
        return;
    }

    const stats = getPhraseAiCoverageStats(currentSetIndex, 'part2', items);
    if (part2State.isGenerating || stats.cachedCount === 0) {
        workspace.innerHTML = renderPhraseAiBatchSetupCardHtml('part2', items, stats, part2State);
        return;
    }

    ensurePart2Session(items);
    const deck = part2State.deck;
    const total = deck.length;
    const card = deck[part2State.currentIndex];
    const ex = card ? getPhraseAiCachedExercise(currentSetIndex, 'part2', card.eng) : null;
    const savedAtt = card ? getPhraseAiAttempt(currentSetIndex, 'part2', card.eng) : null;

    let correctCount = 0;
    let wrongCount = 0;
    deck.forEach(it => {
        const att = getPhraseAiAttempt(currentSetIndex, 'part2', it.eng);
        if (att?.status === 'correct') correctCount++;
        else if (att?.status === 'wrong' || att?.status === 'revealed') wrongCount++;
    });

    const missingCount = stats.missingItems.length;
    const { hasKey } = getGeminiSettings();

    const topBarHtml = `
        <div class="phrase-practice-topbar">
            <div class="phrase-stats-row">
                <div class="phrase-stat-pill">Câu <strong>${part2State.currentIndex + 1} / ${total}</strong></div>
                <div class="phrase-stat-pill is-correct">✅ <strong>${correctCount}</strong></div>
                <div class="phrase-stat-pill is-wrong">❌ <strong>${wrongCount}</strong></div>
                <div class="phrase-stat-pill">💾 Cache <strong>${stats.cachedCount}/${stats.total}</strong></div>
            </div>
            <div class="phrase-actions-row">
                <button type="button" class="btn btn-sm ${part2State.showViTranslation ? 'btn-primary' : 'btn-outline'}" onclick="togglePart2ViTranslation()" title="Bật/tắt nghĩa tiếng Việt toàn câu">
                    👁️ Nghĩa câu
                </button>
                <button type="button" class="btn btn-sm ${part2State.shuffled ? 'btn-primary' : 'btn-outline'}" onclick="togglePart2Shuffle()" title="Trộn thứ tự câu">
                    🔀 Trộn
                </button>
                <button type="button" class="btn btn-outline btn-sm" onclick="prevPart2Card()">◀ Trước</button>
                <button type="button" class="btn btn-outline btn-sm" onclick="randomPart2Card()">🎲 Ngẫu nhiên</button>
                <button type="button" class="btn btn-outline btn-sm" onclick="nextPart2Card()">Tiếp ▶</button>
                ${missingCount > 0 ? `<button type="button" class="btn btn-primary btn-sm" onclick="generatePhraseStageExercises('part2', 'missing')">✨ +${missingCount} cụm mới</button>` : ''}
                <button type="button" class="btn btn-ghost btn-sm" onclick="generatePhraseStageExercises('part2', 'all')" title="Gọi AI tạo lại toàn bộ câu ngữ cảnh mới">🔄 Tạo lại đề</button>
                <button type="button" class="btn btn-ghost btn-sm" onclick="resetPart2Session()" title="Xóa lượt làm bài hiện tại (giữ nguyên Cache AI)">🧹 Làm lại</button>
            </div>
        </div>
    `;

    let cardBodyHtml = '';
    if (!ex) {
        const originIdx = items.findIndex(it => normalizePhraseInput(it.eng) === normalizePhraseInput(card.eng));
        cardBodyHtml = `
            <div class="part2-missing-card">
                <div style="font-size: 15px; font-weight: 700; color: var(--text-main);">Cụm từ "${escapeHtml(card.eng)}" chưa có câu ngữ cảnh AI</div>
                <div style="font-size: 13px; color: var(--text-muted); margin-top: 6px;">Nghĩa: ${escapeHtml(card.vie || '(Chưa có nghĩa)')} ${renderPatternBadgeHtml(card.pattern)}</div>
                <div style="margin-top: 14px; display: flex; gap: 8px; flex-wrap: wrap;">
                    <button type="button" class="btn btn-primary btn-sm" onclick="generatePhraseStageExercises('part2', 'single', ${originIdx >= 0 ? originIdx : 0})">✨ Sinh câu cho cụm này</button>
                    ${missingCount > 1 ? `<button type="button" class="btn btn-secondary btn-sm" onclick="generatePhraseStageExercises('part2', 'missing')">✨ Sinh tất cả ${missingCount} cụm còn thiếu</button>` : ''}
                </div>
            </div>
        `;
    } else {
        const fullSent = buildPart2FullSentence(ex);
        const safeFullSentAttr = escapeHtml(fullSent);
        const inputStatusClass = part2State.status === 'correct'
            ? 'is-correct'
            : (part2State.status === 'wrong' || part2State.status === 'revealed')
                ? 'is-wrong'
                : '';

        let resultHtml = '';
        if (part2State.isCheckingAi) {
            resultHtml = `
                <div class="ai-loading-card" style="min-height: 160px; margin-top: 16px;">
                    <div class="ai-spinner"></div>
                    <strong style="font-size: 14px; color: var(--text-main);">AI đang kiểm tra thì &amp; ngữ pháp cho câu của bạn...</strong>
                    <div id="part2LoadingSubtext" style="font-size: 12.5px; color: var(--text-muted);">Đang phân tích cách chia động từ &amp; sắc thái ngữ cảnh...</div>
                </div>
            `;
        } else if (part2State.error) {
            resultHtml = `<div style="margin-top: 16px;">${renderAiErrorPanelHtml({
                error: part2State.error,
                errorStatus: part2State.errorStatus,
                retryOnClick: 'submitPart2Answer(true)',
                retryLabel: 'Chấm lại bằng AI',
                switchFnName: 'switchPart2CheckModelAndRetry'
            })}</div>`;
        } else if (part2State.status !== 'idle') {
            const boxClass = part2State.status === 'correct' ? 'is-correct' : part2State.status === 'wrong' ? 'is-wrong' : 'is-revealed';
            const heading = part2State.status === 'correct'
                ? '🎉 Chính xác! Khớp chuẩn ngữ cảnh.'
                : part2State.status === 'wrong'
                    ? `❌ Chưa khớp đáp án chuẩn — Đáp án mẫu: "${escapeHtml(ex.expectedAnswer)}"`
                    : `💡 Đáp án mẫu: "${escapeHtml(ex.expectedAnswer)}"`;

            const pre = ex.sentenceBefore ? `${escapeHtml(ex.sentenceBefore)} ` : '';
            const mid = `<mark class="part1-answer-highlight">${escapeHtml(ex.expectedAnswer)}</mark>`;
            const suf = ex.sentenceAfter ? ` ${escapeHtml(ex.sentenceAfter)}` : '';
            const showAskAiBtn = part2State.status === 'wrong' && hasKey && (!savedAtt || !savedAtt.feedback) && (part2State.userInput || '').trim();

            resultHtml = `
                <div class="part1-result-box ${boxClass}">
                    <div class="part1-result-answer">
                        <strong>${heading}</strong>
                        <button type="button" class="btn btn-outline btn-sm" data-phrase="${safeFullSentAttr}" onclick="speakWord(this.getAttribute('data-phrase'), 'en-US')">🔊 Nghe câu</button>
                    </div>
                    <div class="part2-full-sentence-preview">${pre}${mid}${suf}</div>
                    ${ex.grammarHint ? `<div class="part2-grammar-note">💡 <strong>Ngữ pháp:</strong> ${escapeHtml(ex.grammarHint)}</div>` : ''}
                    ${!part2State.showViTranslation && ex.sentenceVi ? `<div class="part2-grammar-note">🇻🇳 <strong>Dịch nghĩa:</strong> ${escapeHtml(ex.sentenceVi)}</div>` : ''}
                    ${showAskAiBtn ? `<div style="margin-top: 10px;"><button type="button" class="btn btn-secondary btn-sm" onclick="submitPart2Answer(true)">🤖 Hỏi AI đánh giá biến thể câu vừa nhập</button></div>` : ''}
                </div>
            `;

            if (savedAtt && savedAtt.feedback) {
                resultHtml += `
                    <div style="margin-top: 14px;">
                        ${renderAiFeedbackCard(savedAtt.feedback, buildPart2FullSentence(ex, savedAtt.userInput || ex.expectedAnswer), {
                            model: savedAtt.model,
                            fallbackFrom: savedAtt.fallbackFrom || null,
                            latencyMs: savedAtt.latencyMs
                        })}
                    </div>
                `;
            }
        }

        const primaryBtnLabel = part2State.isCheckingAi
            ? '⏳ Đang kiểm tra...'
            : part2State.status === 'idle'
                ? 'Kiểm tra (Enter)'
                : 'Câu tiếp theo →';

        cardBodyHtml = `
            ${part2State.showViTranslation ? `
                <div class="part1-meaning-box">
                    <div class="part1-meaning-label">Ngữ cảnh tiếng Việt</div>
                    <div class="part1-meaning-text part2-vi-sentence">${escapeHtml(ex.sentenceVi || card.vie || '')}</div>
                </div>
            ` : `
                <div class="part1-meaning-box">
                    <div class="part1-meaning-label">Chế độ thử thách (Đã ẩn nghĩa câu Việt)</div>
                    <div class="part2-vi-hidden-note">Nghĩa cụm mục tiêu: <strong>${escapeHtml(card.vie || '')}</strong></div>
                </div>
            `}

            <div class="part2-cloze-sentence-box ${inputStatusClass}">
                <div class="part2-cloze-flow">
                    ${ex.sentenceBefore ? `<span class="part2-sent-segment">${escapeHtml(ex.sentenceBefore)}</span>` : ''}
                    <span class="part2-blank-wrap">
                        <input
                            type="text"
                            id="part2ClozeInput"
                            class="part2-cloze-input"
                            placeholder="Điền cụm từ phù hợp..."
                            value="${escapeHtml(part2State.userInput)}"
                            oninput="handlePart2Input(this.value)"
                            onkeydown="handlePart2Keydown(event)"
                            autocomplete="off"
                            spellcheck="false"
                            ${part2State.isCheckingAi ? 'disabled' : ''}
                        >
                    </span>
                    ${ex.sentenceAfter ? `<span class="part2-sent-segment">${escapeHtml(ex.sentenceAfter)}</span>` : ''}
                </div>
            </div>

            <div class="part2-hint-strip">
                <button type="button" class="part2-target-hint-btn ${part2State.showTargetHint ? 'is-open' : ''}" onclick="togglePart2TargetHint()">
                    💡 Cụm gốc: ${part2State.showTargetHint ? `<strong>${escapeHtml(card.eng)}</strong>` : 'Bấm để gợi ý'}
                </button>
                ${renderPatternBadgeHtml(card.pattern)}
                <button type="button" class="btn btn-outline btn-sm" data-phrase="${safeFullSentAttr}" onclick="speakWord(this.getAttribute('data-phrase'), 'en-US')">🔊 Nghe câu (Tab)</button>
            </div>

            ${resultHtml}

            <div class="part1-card-actions" style="margin-top: 16px;">
                <div class="part1-shortcut-bar">
                    <span><span class="kbd-chip">Enter</span> Kiểm tra / Tiếp</span> •
                    <span><span class="kbd-chip">F2</span> Đáp án</span> •
                    <span><span class="kbd-chip">Tab</span> Nghe câu</span> •
                    <span><span class="kbd-chip">Alt+S</span> Đánh dấu ⭐</span>
                </div>
                <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                    <button type="button" class="btn btn-ghost btn-sm" onclick="revealPart2Answer()" ${part2State.isCheckingAi ? 'disabled' : ''}>💡 Xem đáp án</button>
                    <button type="button" id="part2NextBtn" class="btn btn-primary btn-sm" onclick="submitPart2Answer()" onkeydown="handlePart2Keydown(event)" ${part2State.isCheckingAi ? 'disabled' : ''}>
                        ${primaryBtnLabel}
                    </button>
                </div>
            </div>
        `;
    }

    workspace.innerHTML = `
        ${topBarHtml}
        <div class="part1-card part2-card" onkeydown="handlePart2Keydown(event)">
            <div class="part1-progress-track">
                <div class="part1-progress-fill" style="width: ${Math.round(((part2State.currentIndex + 1) / total) * 100)}%"></div>
            </div>
            <div class="part1-card-meta">
                <div class="part1-badges">
                    <span class="badge badge-info">Phần 2: Điền Cụm Từ Vào Ngữ Cảnh</span>
                    <span class="badge badge-info">Câu ${part2State.currentIndex + 1}/${total}</span>
                    ${card.type ? `<span class="word-type-badge" style="display:inline-block;">${escapeHtml(card.type)}</span>` : ''}
                </div>
                <button type="button" class="btn btn-ghost btn-sm" onclick="togglePhraseStudyStar(${card.wordIndex}, () => { renderPhraseAIBanner(); renderPhraseAIWorkspace(); })">
                    ${card.starred ? '⭐ Đã đánh dấu ôn' : '☆ Đánh dấu ôn'}
                </button>
            </div>
            ${cardBodyHtml}
        </div>
        ${renderPhraseCatalogPanel()}
    `;
}

// ==========================================================================
// PART 3 ENGINE: SENTENCE TRANSLATION + AI GRADER (Dau TOEIC STYLE)
// ==========================================================================

function ensurePart3Session(items, forceReset = false) {
    const contextKey = `${currentSetIndex}::${currentPhraseFilter}`;
    if (forceReset || part3State.contextKey !== contextKey) {
        part3State.contextKey = contextKey;
        const firstReady = items.findIndex(it => Boolean(getPhraseAiCachedExercise(currentSetIndex, 'part3', it.eng)));
        part3State.currentIndex = firstReady >= 0 ? firstReady : 0;
        part3State.showReference = false;
        part3State.error = null;
        part3State.errorStatus = null;
        part3State.isGrading = false;
        const first = items[part3State.currentIndex];
        const saved = first ? getPhraseAiAttempt(currentSetIndex, 'part3', first.eng) : null;
        part3State.draftText = saved ? (saved.userSentence || '') : '';
    }
    if (items.length > 0 && part3State.currentIndex >= items.length) {
        part3State.currentIndex = 0;
    }
}

window.selectPart3Phrase = function(idx) {
    const items = getFilteredPhraseItems();
    if (idx < 0 || idx >= items.length) return;
    part3State.currentIndex = idx;
    part3State.showReference = false;
    part3State.error = null;
    part3State.errorStatus = null;
    part3State.isGrading = false;
    const saved = getPhraseAiAttempt(currentSetIndex, 'part3', items[idx].eng);
    part3State.draftText = saved ? (saved.userSentence || '') : '';
    renderPart3Workspace(items);
    document.getElementById('phraseAiWorkspace')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    setTimeout(() => document.getElementById('part3TranslationInput')?.focus?.(), 30);
};

window.prevPart3Phrase = function() {
    const items = getFilteredPhraseItems();
    if (items.length === 0) return;
    selectPart3Phrase(part3State.currentIndex > 0 ? part3State.currentIndex - 1 : items.length - 1);
};

window.nextPart3Phrase = function() {
    const items = getFilteredPhraseItems();
    if (items.length === 0) return;
    selectPart3Phrase((part3State.currentIndex + 1) % items.length);
};

window.randomPart3Phrase = function() {
    const items = getFilteredPhraseItems();
    if (items.length <= 1) return;
    let randIdx = Math.floor(Math.random() * items.length);
    if (randIdx === part3State.currentIndex) randIdx = (randIdx + 1) % items.length;
    selectPart3Phrase(randIdx);
};

window.togglePart3Reference = function() {
    part3State.showReference = !part3State.showReference;
    renderPart3Workspace(getFilteredPhraseItems());
};

window.clearPart3Draft = function() {
    part3State.draftText = '';
    part3State.error = null;
    const ta = document.getElementById('part3TranslationInput');
    if (ta) {
        ta.value = '';
        ta.focus?.();
        handlePart3DraftInput('');
    }
};

window.handlePart3DraftInput = function(val) {
    part3State.draftText = val;
    const items = getFilteredPhraseItems();
    const targetItem = items[part3State.currentIndex];
    const wordCount = val.trim() ? val.trim().split(/\s+/).length : 0;

    const countEl = document.getElementById('part3WordCount');
    if (countEl) countEl.textContent = `${wordCount} từ`;

    const matchEl = document.getElementById('part3PhraseMatchPill');
    if (matchEl && targetItem) {
        const matched = checkTargetPhrasePresence(val, targetItem.eng);
        matchEl.className = `phrase-match-pill ${matched ? 'matched' : 'pending'}`;
        matchEl.textContent = matched
            ? `✓ Đã dùng cụm "${targetItem.eng}"`
            : `Gợi ý dùng cụm "${targetItem.eng}"`;
    }
};

window.handlePart3Keydown = function(event) {
    if (!event) return;
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        submitPart3Grading();
    }
};

window.submitPart3Grading = async function() {
    if (part3State.isGrading || part3State.isGenerating) return;

    const items = getFilteredPhraseItems();
    const targetItem = items[part3State.currentIndex];
    if (!targetItem) return;

    const ex = getPhraseAiCachedExercise(currentSetIndex, 'part3', targetItem.eng);
    if (!ex) {
        showToast('✨ Hãy tạo đề dịch cho cụm từ này trước khi chấm bài.');
        return;
    }

    const { hasKey } = getGeminiSettings();
    if (!hasKey) {
        showToast('🔑 Vui lòng nhập Gemini API Key trước để AI chấm bản dịch!');
        openAiSettingsModal();
        return;
    }

    const ta = document.getElementById('part3TranslationInput');
    const sentence = (ta ? ta.value : part3State.draftText || '').trim();
    part3State.draftText = sentence;

    if (!sentence) {
        showToast('✍️ Hãy viết bản dịch tiếng Anh của bạn trước khi bấm chấm điểm!');
        if (ta) ta.focus?.();
        return;
    }

    if (sentence.split(/\s+/).length < 3) {
        showToast('💡 Câu hơi ngắn — hãy viết câu dịch đầy đủ (ít nhất 3 từ) để AI đánh giá chính xác.');
        if (ta) ta.focus?.();
        return;
    }

    part3State.isGrading = true;
    part3State.error = null;
    part3State.errorStatus = null;
    renderPart3Workspace(items);

    const patternNote = targetItem.pattern
        ? `\nExpected grammatical pattern after "${targetItem.eng}": "${targetItem.pattern}"`
        : '';

    const systemInstruction = `You are a friendly, expert TOEIC Writing & Vietnamese-to-English translation coach.
Evaluate the learner's English translation carefully against:
1. Semantic accuracy compared to the Vietnamese source prompt ("promptVi"). Check for omissions, mistranslations, or wrong nuance.
2. Proper usage of the target phrase "${targetItem.eng}" (and its expected following pattern if provided).
3. Grammar accuracy, natural business/TOEIC tone, and coherence.
Respond strictly in JSON matching the requested schema. Preserve the learner's meaning in "corrected_sentence", making only necessary fixes. Write "verdict", all error "reason" fields, and "overall_explanation_vi" in clear, encouraging Vietnamese.`;

    const prompt = `Vietnamese source prompt to translate: "${ex.promptVi}"
Target English phrase: "${targetItem.eng}" (${targetItem.type || 'phrase'})${patternNote}
Reference model translation: "${ex.referenceEn || ''}"
Learner's English translation: "${sentence}"

Grade on 0-5 scale (0.5 steps), estimate TOEIC Writing band (e.g. "150-170"), check semantic equivalence to Vietnamese prompt AND correct target phrase usage, explain mistakes concisely in Vietnamese, and offer 1-2 natural native/TOEIC alternatives.`;

    try {
        const res = await callGeminiInteraction({
            input: prompt,
            systemInstruction,
            responseSchema: PART4_GRADING_SCHEMA,
            thinkingLevel: 'low',
            timeoutMs: 22000,
            maxRetries: 1,
            allowFallback: true,
            onStatusUpdate: (info) => {
                const subEl = document.getElementById('part3LoadingSubtext');
                if (!subEl || !info) return;
                if (info.phase === 'retry') {
                    const mLabel = GEMINI_MODEL_LABELS[info.model] || info.model;
                    subEl.textContent = `⏳ ${mLabel} đang bận (${info.status || '...'}), tự động thử lại lần ${info.attempt}...`;
                } else if (info.phase === 'fallback') {
                    const fromLabel = GEMINI_MODEL_LABELS[info.fromModel] || info.fromModel;
                    const toLabel = GEMINI_MODEL_LABELS[info.toModel] || info.toModel;
                    subEl.textContent = `⚡ ${fromLabel} quá tải — tự chuyển sang ${toLabel} để chấm ngay...`;
                }
            }
        });

        const parsed = res.parsedJson || safeParseAiJson(res.text);
        if (!parsed || typeof parsed !== 'object') {
            throw new Error('AI trả về định dạng chưa hợp lệ. Vui lòng bấm chấm lại.');
        }

        savePhraseAiAttempt(currentSetIndex, 'part3', targetItem.eng, {
            userSentence: sentence,
            feedback: parsed,
            model: res.model,
            fallbackFrom: res.fallbackFrom || null,
            latencyMs: res.latencyMs
        });

        part3State.isGrading = false;
        renderPart3Workspace(items);

        if (res.fallbackFrom && res.fallbackFrom !== res.model) {
            const fromLabel = GEMINI_MODEL_LABELS[res.fallbackFrom] || res.fallbackFrom;
            const toLabel = GEMINI_MODEL_LABELS[res.model] || res.model;
            showToast(`⚡ ${fromLabel} quá tải — đã tự động chấm bằng ${toLabel}!`);
        }
    } catch (err) {
        part3State.isGrading = false;
        part3State.error = err.message || 'Lỗi khi gọi Gemini AI chấm bản dịch.';
        part3State.errorStatus = err.status || null;
        renderPart3Workspace(items);
    }
};

window.switchPart3ModelAndRetry = function(modelId) {
    const { apiKey } = getGeminiSettings();
    const targetModel = normalizeGeminiModel(modelId);
    saveGeminiSettings(apiKey, targetModel);
    showToast(`⚡ Đã chuyển sang ${GEMINI_MODEL_LABELS[targetModel] || targetModel} — đang chấm lại...`);
    return submitPart3Grading();
};

function renderPart3Workspace(items) {
    const workspace = document.getElementById('phraseAiWorkspace');
    if (!workspace) return;

    if (items.length === 0) {
        workspace.innerHTML = renderEmptyPhraseStateHtml();
        return;
    }

    const stats = getPhraseAiCoverageStats(currentSetIndex, 'part3', items);
    if (part3State.isGenerating || stats.cachedCount === 0) {
        workspace.innerHTML = renderPhraseAiBatchSetupCardHtml('part3', items, stats, part3State);
        return;
    }

    ensurePart3Session(items);
    const total = items.length;
    const targetItem = items[part3State.currentIndex];
    const ex = getPhraseAiCachedExercise(currentSetIndex, 'part3', targetItem.eng);
    const savedAttempt = getPhraseAiAttempt(currentSetIndex, 'part3', targetItem.eng);
    const gradedCount = items.filter(it => Boolean(getPhraseAiAttempt(currentSetIndex, 'part3', it.eng)?.feedback)).length;
    const missingCount = stats.missingItems.length;

    const { hasKey, modelLabel } = getGeminiSettings();
    const wordCount = part3State.draftText.trim() ? part3State.draftText.trim().split(/\s+/).length : 0;
    const isMatched = checkTargetPhrasePresence(part3State.draftText, targetItem.eng);

    const topBarHtml = `
        <div class="phrase-practice-topbar">
            <div class="phrase-stats-row">
                <div class="phrase-stat-pill">Câu <strong>${part3State.currentIndex + 1} / ${total}</strong></div>
                <div class="phrase-stat-pill is-correct">✅ Đã dịch: <strong>${gradedCount}/${total}</strong></div>
                <div class="phrase-stat-pill">💾 Cache <strong>${stats.cachedCount}/${stats.total}</strong></div>
            </div>
            <div class="phrase-actions-row">
                <button type="button" class="btn btn-outline btn-sm" onclick="prevPart3Phrase()">◀ Trước</button>
                <button type="button" class="btn btn-outline btn-sm" onclick="randomPart3Phrase()">🎲 Ngẫu nhiên</button>
                <button type="button" class="btn btn-outline btn-sm" onclick="nextPart3Phrase()">Tiếp ▶</button>
                ${missingCount > 0 ? `<button type="button" class="btn btn-primary btn-sm" onclick="generatePhraseStageExercises('part3', 'missing')">✨ +${missingCount} cụm mới</button>` : ''}
                <button type="button" class="btn btn-ghost btn-sm" onclick="generatePhraseStageExercises('part3', 'all')" title="Gọi AI tạo lại toàn bộ đề dịch mới">🔄 Tạo lại đề</button>
            </div>
        </div>
    `;

    let leftPaneHtml = '';
    if (!ex) {
        leftPaneHtml = `
            <div class="part4-prompt-card part3-prompt-card">
                <div class="part1-card-meta">
                    <span class="badge badge-info">Phần 3: Luyện Dịch &amp; Viết Câu Hoàn Chỉnh</span>
                    <button type="button" class="btn btn-ghost btn-sm" onclick="togglePhraseStudyStar(${targetItem.wordIndex}, () => { renderPhraseAIBanner(); renderPart3Workspace(getFilteredPhraseItems()); })">
                        ${targetItem.starred ? '⭐' : '☆'}
                    </button>
                </div>
                <div class="part2-missing-card" style="margin-top: 8px;">
                    <div style="font-size: 15px; font-weight: 700; color: var(--text-main);">Cụm từ "${escapeHtml(targetItem.eng)}" chưa có đề dịch AI</div>
                    <div style="font-size: 13px; color: var(--text-muted); margin-top: 6px;">Nghĩa: ${escapeHtml(targetItem.vie || '(Chưa có nghĩa)')} ${renderPatternBadgeHtml(targetItem.pattern)}</div>
                    <div style="margin-top: 14px; display: flex; gap: 8px; flex-wrap: wrap;">
                        <button type="button" class="btn btn-primary btn-sm" onclick="generatePhraseStageExercises('part3', 'single', ${part3State.currentIndex})">✨ Sinh đề dịch cho cụm này</button>
                        ${missingCount > 1 ? `<button type="button" class="btn btn-secondary btn-sm" onclick="generatePhraseStageExercises('part3', 'missing')">✨ Sinh tất cả ${missingCount} cụm còn thiếu</button>` : ''}
                    </div>
                </div>
            </div>
        `;
    } else {
        const tagsHtml = (ex.targetTags || [targetItem.eng]).map((tag, idx) => {
            const isPrimary = normalizePhraseInput(tag) === normalizePhraseInput(targetItem.eng) || idx === 0;
            const isPattern = targetItem.pattern && tag.trim() === targetItem.pattern.trim();
            if (isPattern) {
                return renderPatternBadgeHtml(tag, 'is-chip');
            }
            return `<button type="button" class="part3-tag-chip ${isPrimary ? 'is-primary' : ''}" data-phrase="${escapeHtml(tag)}" onclick="speakWord(this.getAttribute('data-phrase'), 'en-US')" title="Bấm để nghe phát âm">${isPrimary ? '🎯 ' : ''}${escapeHtml(tag)}</button>`;
        }).join('');

        leftPaneHtml = `
            <div class="part4-prompt-card part3-prompt-card">
                <div class="part1-card-meta" style="margin-bottom: 10px;">
                    <div class="part1-badges">
                        <span class="badge badge-info">Phần 3: Dịch Việt → Anh</span>
                        ${targetItem.type ? `<span class="word-type-badge" style="display:inline-block;">${escapeHtml(targetItem.type)}</span>` : ''}
                    </div>
                    <button type="button" class="btn btn-ghost btn-sm" onclick="togglePhraseStudyStar(${targetItem.wordIndex}, () => { renderPhraseAIBanner(); renderPart3Workspace(getFilteredPhraseItems()); })" title="Đánh dấu cần ôn">
                        ${targetItem.starred ? '⭐ Đã đánh dấu' : '☆ Đánh dấu'}
                    </button>
                </div>

                <div class="part3-vi-prompt-box">
                    <div class="part1-meaning-label">ĐỀ BÀI TIẾNG VIỆT — HÃY DỊCH SANG TIẾNG ANH</div>
                    <div class="part3-vi-prompt-text">"${escapeHtml(ex.promptVi)}"</div>
                </div>

                <div class="part3-tags-section">
                    <div class="part3-tags-label">🏷️ Tag từ khóa &amp; cấu trúc gợi ý (bấm thẻ để nghe phát âm):</div>
                    <div class="part3-tags-row">${tagsHtml}</div>
                    ${ex.grammarFocus ? `<div class="part3-grammar-focus">💡 ${escapeHtml(ex.grammarFocus)}</div>` : ''}
                </div>

                <div class="part3-ref-row">
                    <button type="button" class="btn btn-ghost btn-sm" onclick="togglePart3Reference()">
                        ${part3State.showReference ? '🙈 Ẩn câu mẫu tham khảo' : '💡 Xem câu mẫu tham khảo'}
                    </button>
                    ${part3State.showReference && ex.referenceEn ? `
                        <div class="part3-ref-box">
                            <span>${escapeHtml(ex.referenceEn)}</span>
                            <button type="button" class="btn btn-outline btn-sm" data-phrase="${escapeHtml(ex.referenceEn)}" onclick="speakWord(this.getAttribute('data-phrase'), 'en-US')">🔊 Nghe</button>
                        </div>
                    ` : ''}
                </div>

                <label for="part3TranslationInput" style="display:block; font-size: 13px; font-weight: 700; color: var(--text-main); margin: 12px 0 8px;">
                    ✍️ Bản dịch tiếng Anh của bạn:
                </label>
                <textarea
                    id="part3TranslationInput"
                    class="part4-textarea"
                    placeholder="Dịch câu tiếng Việt trên sang tiếng Anh hoàn chỉnh (Ctrl+Enter để AI chấm)..."
                    oninput="handlePart3DraftInput(this.value)"
                    onkeydown="handlePart3Keydown(event)"
                    ${part3State.isGrading ? 'disabled' : ''}
                >${escapeHtml(part3State.draftText)}</textarea>

                <div class="part4-live-meta">
                    <span id="part3PhraseMatchPill" class="phrase-match-pill ${isMatched ? 'matched' : 'pending'}">
                        ${isMatched ? `✓ Đã dùng cụm "${escapeHtml(targetItem.eng)}"` : `Gợi ý dùng cụm "${escapeHtml(targetItem.eng)}"`}
                    </span>
                    <span id="part3WordCount" style="color: var(--text-muted);">${wordCount} từ</span>
                </div>

                <div class="part4-submit-row">
                    <div style="display: flex; gap: 8px;">
                        <button type="button" class="btn btn-ghost btn-sm" onclick="clearPart3Draft()" ${part3State.isGrading ? 'disabled' : ''}>🧹 Xóa nháp</button>
                        <button type="button" class="btn btn-outline btn-sm" onclick="nextPart3Phrase()" ${part3State.isGrading ? 'disabled' : ''}>Câu tiếp &rarr;</button>
                    </div>
                    <button type="button" id="btnSubmitPart3AI" class="btn btn-primary" onclick="submitPart3Grading()" ${part3State.isGrading ? 'disabled' : ''}>
                        ${part3State.isGrading ? '⏳ AI đang chấm dịch...' : '✨ AI Chấm Bài Dịch (Ctrl+Enter)'}
                    </button>
                </div>
            </div>
        `;
    }

    let rightPaneHtml = '';
    if (part3State.isGrading) {
        rightPaneHtml = `
            <div class="ai-loading-card">
                <div class="ai-spinner"></div>
                <strong style="font-size: 15px; color: var(--text-main);">AI Đậu TOEIC đang chấm bản dịch của bạn...</strong>
                <div id="part3LoadingSubtext" style="font-size: 13px; color: var(--text-muted);">Đang đối chiếu độ sát nghĩa Việt–Anh với ${escapeHtml(modelLabel)}...</div>
            </div>
        `;
    } else if (part3State.error) {
        rightPaneHtml = renderAiErrorPanelHtml({
            error: part3State.error,
            errorStatus: part3State.errorStatus,
            retryOnClick: 'submitPart3Grading()',
            retryLabel: 'Chấm lại ngay',
            switchFnName: 'switchPart3ModelAndRetry'
        });
    } else if (savedAttempt && savedAttempt.feedback) {
        rightPaneHtml = renderAiFeedbackCard(savedAttempt.feedback, savedAttempt.userSentence, {
            model: savedAttempt.model,
            fallbackFrom: savedAttempt.fallbackFrom || null,
            latencyMs: savedAttempt.latencyMs
        });
    } else {
        rightPaneHtml = `
            <div class="ai-feedback-preview-card">
                <div class="ai-feedback-header">
                    <div>
                        <strong style="font-size: 14px; color: var(--text-main);">📋 Khu vực AI Chấm Dịch (Chuẩn Đậu TOEIC)</strong>
                        <div style="font-size: 12px; color: var(--text-muted);">Dịch câu tiếng Việt bên trái rồi bấm chấm để nhận sửa lỗi chi tiết</div>
                    </div>
                    <span class="ai-score-badge">4 tiêu chí</span>
                </div>
                <div class="part4-rubric-empty">
                    <div style="margin-bottom: 10px;">🎯 <strong>AI sẽ chấm bản dịch của bạn dựa trên:</strong></div>
                    <div>1. <strong>Độ sát nghĩa (Accuracy):</strong> Truyền tải đủ ý câu tiếng Việt, không thiếu/sai sắc thái.</div>
                    <div>2. <strong>Từ vựng &amp; Cụm mục tiêu:</strong> Dùng đúng cụm <strong>${escapeHtml(targetItem.eng)}</strong> ${targetItem.pattern ? `(${escapeHtml(targetItem.pattern)})` : ''}.</div>
                    <div>3. <strong>Ngữ pháp (Grammar):</strong> Chia thì, giới từ, cấu trúc câu chính xác.</div>
                    <div>4. <strong>Độ tự nhiên (Naturalness):</strong> Văn phong chuẩn TOEIC &amp; công sở.</div>
                    ${!hasKey ? `<div style="margin-top: 14px;"><button type="button" class="btn btn-primary btn-sm" onclick="openAiSettingsModal()">🔑 Nhập Gemini API Key để kích hoạt</button></div>` : ''}
                </div>
            </div>
        `;
    }

    workspace.innerHTML = `
        ${topBarHtml}
        <div class="phrase-workspace-grid">
            ${leftPaneHtml}
            <div id="part3FeedbackPane">${rightPaneHtml}</div>
        </div>
        ${renderPhraseCatalogPanel()}
    `;
}

// ==========================================================================
// PHRASE AI WORKSPACE ROUTER
// ==========================================================================

function renderPhraseAIWorkspace() {
    const workspace = document.getElementById('phraseAiWorkspace');
    if (!workspace) return;

    const items = getFilteredPhraseItems();

    if (currentPhraseStage === 'part1') {
        renderPart1Workspace(items);
    } else if (currentPhraseStage === 'part2') {
        renderPart2Workspace(items);
    } else if (currentPhraseStage === 'part3') {
        renderPart3Workspace(items);
    } else if (currentPhraseStage === 'part4') {
        renderPart4Workspace(items);
    }
}

window.renderPhraseAISection = function() {
    renderPhraseAIBanner();

    ['part1', 'part2', 'part3', 'part4'].forEach(st => {
        const cap = st.charAt(0).toUpperCase() + st.slice(1);
        const btn = document.getElementById(`phraseStageBtn${cap}`);
        if (btn) btn.classList.toggle('active', currentPhraseStage === st);
    });

    renderPhraseAIWorkspace();
};

// ==========================================================================
// 9. APP RESTORATION & INITIAL LAUNCH
// ==========================================================================

function restoreNavState() {
    initTheme();
    initShortcutHelpPopover();
    updateAiStatusUI();

    let navState = null;
    try {
        const raw = localStorage.getItem('toeicNavState');
        if (raw) navState = JSON.parse(raw);
    } catch (e) {
        navState = null;
    }

    if (!navState) {
        renderLibrary();
        return;
    }

    // 1. Restore auto-speak state
    if (typeof navState.isAutoSpeakEnabled === 'boolean') {
        isAutoSpeakEnabled = navState.isAutoSpeakEnabled;
        const iconEl = document.getElementById('speakIcon');
        const textEl = document.getElementById('speakStatusText');
        if (iconEl && textEl) {
            iconEl.textContent = isAutoSpeakEnabled ? '🔊' : '🔇';
            textEl.textContent = isAutoSpeakEnabled ? 'Đọc: BẬT' : 'Đọc: TẮT';
        }
    }

    // 1b. Restore Phrase AI stage & filter
    if (navState.currentPhraseStage && ['part1', 'part2', 'part3', 'part4'].includes(navState.currentPhraseStage)) {
        currentPhraseStage = navState.currentPhraseStage;
    }
    if (navState.currentPhraseFilter && ['all', 'starred'].includes(navState.currentPhraseFilter)) {
        currentPhraseFilter = navState.currentPhraseFilter;
    }

    // 2. Restore library sub-tab (sets, phrases, or folders)
    if (navState.currentLibraryTab) {
        currentLibraryTab = ['sets', 'phrases', 'folders'].includes(navState.currentLibraryTab)
            ? navState.currentLibraryTab
            : 'sets';
        const btnSets = document.getElementById('libTabSets');
        const btnPhrases = document.getElementById('libTabPhrases');
        const btnFolders = document.getElementById('libTabFolders');
        const setsCont = document.getElementById('setsContainer');
        const phrasesCont = document.getElementById('phrasesContainer');
        const foldersCont = document.getElementById('foldersContainer');
        if (btnSets) btnSets.classList.toggle('active', currentLibraryTab === 'sets');
        if (btnPhrases) btnPhrases.classList.toggle('active', currentLibraryTab === 'phrases');
        if (btnFolders) btnFolders.classList.toggle('active', currentLibraryTab === 'folders');
        if (setsCont) setsCont.style.display = currentLibraryTab === 'sets' ? 'block' : 'none';
        if (phrasesCont) phrasesCont.style.display = currentLibraryTab === 'phrases' ? 'block' : 'none';
        if (foldersCont) foldersCont.style.display = currentLibraryTab === 'folders' ? 'block' : 'none';
    }

    // 3. Restore opened folder explorer if user was inside one
    if (navState.currentOpenedFolder) {
        currentOpenedFolder = navState.currentOpenedFolder;
    }

    // 4. Restore target view
    if (navState.currentView === 'detail' && (isVirtualHubIndex(navState.currentSetIndex) || (typeof navState.currentSetIndex === 'number' && appData[navState.currentSetIndex]))) {
        currentSetIndex = navState.currentSetIndex;
        currentSetTab = navState.currentSetTab || 'study';
        navigateTo('detail');
        switchSetTab(currentSetTab);
    } else if (navState.currentView === 'test') {
        navigateTo('test');
    } else if (navState.currentView === 'createSet') {
        navigateTo('createSet');
    } else {
        navigateTo('library');
        if (currentOpenedFolder && currentLibraryTab === 'folders') {
            openFolderContents(currentOpenedFolder);
        }
    }
}

// Initial Launch with State Restoration
restoreNavState();

// ==========================================================================
// FIREBASE AUTHENTICATION & CLOUD SYNC MODULE
// ==========================================================================

const firebaseConfig = {
    apiKey: "AIzaSyCaS3gpkKrU1lwQdYtKE3j6S34OfUbJBK4",
    authDomain: "vocab-master-460c7.firebaseapp.com",
    projectId: "vocab-master-460c7",
    storageBucket: "vocab-master-460c7.firebasestorage.app",
    messagingSenderId: "312779519619",
    appId: "1:312779519619:web:20279f5fcdba662fce0db6",
    measurementId: "G-WSVW4MX80C"
};

let firebaseApp = null;
let firebaseAuth = null;
let firestoreDb = null;
let currentUser = null;
let isInitialCloudLoad = true;
let cloudSyncTimeout = null;
let cloudUnsubscribeListener = null;
let lastCloudError = null;
let isCloudListenerHealthy = false;

const RECOMMENDED_FIRESTORE_RULES = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}`;

function formatCloudErrorSummary(err) {
    if (!err) return { code: 'unknown', title: 'Lỗi không xác định', hint: '' };
    const code = err.code || (err.message && err.message.toLowerCase().includes('permission') ? 'permission-denied' : 'unknown');
    if (code === 'permission-denied') {
        return {
            code: 'permission-denied',
            title: 'Bị từ chối quyền truy cập Firestore (permission-denied)',
            hint: 'Quy tắc bảo mật (Rules) chế độ Test Mode 30 ngày trên Firebase đã hết hạn hoặc không cho phép tài khoản này đọc/ghi.'
        };
    }
    if (code === 'unavailable' || (err.message && err.message.toLowerCase().includes('offline'))) {
        return {
            code: 'unavailable',
            title: 'Không kết nối được tới máy chủ Firebase (unavailable)',
            hint: 'Vui lòng kiểm tra kết nối mạng, VPN hoặc thử tắt trình chặn quảng cáo / extension đang chặn firestore.googleapis.com.'
        };
    }
    if (code === 'unauthenticated') {
        return {
            code: 'unauthenticated',
            title: 'Phiên đăng nhập Google đã hết hạn (unauthenticated)',
            hint: 'Vui lòng đăng xuất và đăng nhập lại bằng Google để làm mới phiên xác thực.'
        };
    }
    if (code === 'resource-exhausted') {
        return {
            code: 'resource-exhausted',
            title: 'Vượt quá giới hạn Firestore trong ngày (resource-exhausted)',
            hint: 'Hạn mức Spark miễn phí tạm thời đạt ngưỡng. Dữ liệu vẫn được lưu an toàn trên máy và sẽ đồng bộ lại sau.'
        };
    }
    return {
        code: String(code),
        title: `Lỗi đồng bộ Firebase (${code})`,
        hint: err.message || 'Vui lòng kiểm tra Console (F12) hoặc bấm Thử kết nối lại.'
    };
}

function recordCloudError(operation, error) {
    const info = formatCloudErrorSummary(error);
    lastCloudError = {
        code: info.code,
        title: info.title,
        hint: info.hint,
        rawMessage: error?.message || String(error || 'Unknown error'),
        operation: operation || 'Đồng bộ Cloud',
        timestamp: Date.now()
    };
    const pillLabel = operation && operation.includes('Ghi') ? 'Lỗi lưu Cloud' : 'Lỗi Cloud';
    setSyncStatus('error', pillLabel);
}

function initFirebaseService() {
    if (typeof firebase === 'undefined') {
        console.warn('[Firebase] Firebase SDK chưa tải hoặc thiết bị đang ngoại tuyến.');
        return;
    }

    try {
        if (!firebase.apps.length) {
            firebaseApp = firebase.initializeApp(firebaseConfig);
        } else {
            firebaseApp = firebase.app();
        }

        firebaseAuth = firebase.auth();
        firestoreDb = firebase.firestore();

        // Listen to Auth State Changes
        firebaseAuth.onAuthStateChanged((user) => {
            currentUser = user;
            updateAuthUI(user);

            if (user) {
                console.log('[Firebase] Đã đăng nhập người dùng:', user.email);
                attachCloudRealtimeListener(user);
            } else {
                console.log('[Firebase] Người dùng đang ở chế độ khách (Local only).');
                if (cloudUnsubscribeListener) {
                    cloudUnsubscribeListener();
                    cloudUnsubscribeListener = null;
                }
                isInitialCloudLoad = true;
            }
        });

        // Close user dropdown if clicking outside
        document.addEventListener('click', (e) => {
            const dropdown = document.getElementById('userDropdownMenu');
            const trigger = document.querySelector('.user-avatar-trigger');
            if (dropdown && dropdown.style.display !== 'none') {
                if (!dropdown.contains(e.target) && (!trigger || !trigger.contains(e.target))) {
                    dropdown.style.display = 'none';
                }
            }
        });

    } catch (err) {
        console.error('[Firebase Init Error]', err);
    }
}

async function loginWithGoogle() {
    if (!firebaseAuth) {
        alert("Dịch vụ Firebase đang tải hoặc không thể kết nối. Vui lòng kiểm tra lại kết nối mạng!");
        return;
    }

    const provider = new firebase.auth.GoogleAuthProvider();
    provider.addScope('profile');
    provider.addScope('email');

    try {
        setSyncStatus('syncing', 'Đang kết nối...');
        await firebaseAuth.signInWithPopup(provider);
    } catch (error) {
        console.error("[Login Error]", error);
        setSyncStatus('error', 'Lỗi đăng nhập');
        if (error.code === 'auth/unauthorized-domain') {
            alert("⚠️ Lỗi Tên Miền Chưa Được Cấp Phép:\nTên miền này chưa được thêm vào mục 'Authorized domains' trên Firebase Console.\n\nCách xử lý rất đơn giản:\n1. Mở Firebase Console > Authentication > Settings\n2. Chọn 'Authorized domains' > Bấm 'Add domain'\n3. Thêm: tri1210-user.github.io");
        } else if (error.code === 'auth/popup-blocked') {
            firebaseAuth.signInWithRedirect(provider);
        } else if (error.code !== 'auth/popup-closed-by-user') {
            alert("Đăng nhập thất bại: " + error.message);
        }
    }
}

async function logoutFromGoogle() {
    if (!firebaseAuth) return;
    try {
        if (confirm("Bạn có chắc chắn muốn đăng xuất tài khoản Google không? Dữ liệu của bạn đã được lưu an toàn trên Cloud.")) {
            if (cloudUnsubscribeListener) {
                cloudUnsubscribeListener();
                cloudUnsubscribeListener = null;
            }
            await firebaseAuth.signOut();

            // Clear local storage and state on logout
            appData = [];
            folderData = [{ name: 'Chưa phân loại', color: '#64748b', icon: '📁' }];
            localStorage.removeItem('toeicAppData');
            localStorage.removeItem('toeicFolderData');
            localStorage.removeItem('toeicNavState');

            // Clear study & test cached answers from localStorage
            Object.keys(localStorage).forEach(key => {
                if (key.startsWith('toeic_study_') || key.startsWith('toeic_test_') || key.startsWith('studyAnswers_') || key.startsWith('studyResults_')) {
                    localStorage.removeItem(key);
                }
            });

            currentUser = null;
            isInitialCloudLoad = true;
            updateAuthUI(null);

            const dropdown = document.getElementById('userDropdownMenu');
            if (dropdown) dropdown.style.display = 'none';

            navigateTo('library');
            renderLibrary();
        }
    } catch (error) {
        console.error("[Logout Error]", error);
        alert("Lỗi khi đăng xuất: " + error.message);
    }
}

function updateAuthUI(user) {
    const signInBtn = document.getElementById('googleSignInBtn');
    const userBadge = document.getElementById('userProfileBadge');
    const avatarImg = document.getElementById('userAvatarImg');
    const userNameText = document.getElementById('userNameText');
    const dropdownEmail = document.getElementById('dropdownUserEmail');

    if (user) {
        if (signInBtn) signInBtn.style.display = 'none';
        if (userBadge) userBadge.style.display = 'inline-flex';
        if (avatarImg) {
            avatarImg.src = user.photoURL || 'https://www.gravatar.com/avatar/?d=mp';
            avatarImg.onerror = () => { avatarImg.src = 'https://www.gravatar.com/avatar/?d=mp'; };
        }
        if (userNameText) {
            userNameText.textContent = user.displayName || user.email.split('@')[0];
        }
        if (dropdownEmail) {
            dropdownEmail.textContent = user.email;
        }
        setSyncStatus('syncing', 'Đang kết nối...');
    } else {
        lastCloudError = null;
        isCloudListenerHealthy = false;
        if (signInBtn) signInBtn.style.display = 'inline-flex';
        if (userBadge) userBadge.style.display = 'none';
    }
}

function toggleUserDropdown(event) {
    if (event) event.stopPropagation();
    const dropdown = document.getElementById('userDropdownMenu');
    if (dropdown) {
        dropdown.style.display = dropdown.style.display === 'none' ? 'block' : 'none';
    }
}

function setSyncStatus(status, text) {
    const pill = document.getElementById('syncStatusIndicator');
    const dot = document.getElementById('syncStatusDot');
    const textEl = document.getElementById('syncStatusText');
    const lastSyncEl = document.getElementById('dropdownLastSync');

    if (status === 'synced') {
        lastCloudError = null;
    }

    if (pill) {
        pill.classList.toggle('error-pill', status === 'error');
        if (status === 'error' && lastCloudError) {
            pill.title = `${lastCloudError.title} — Bấm để xem chi tiết & cách khắc phục`;
        } else if (status === 'synced') {
            pill.title = 'Dữ liệu đã đồng bộ lên Cloud • Bấm để đồng bộ ngay';
        } else {
            pill.title = 'Trạng thái đồng bộ đám mây';
        }
    }

    if (dot) {
        dot.className = 'sync-dot ' + (status || 'synced');
    }
    if (textEl && text) {
        textEl.textContent = text;
    }
    if (lastSyncEl) {
        if (status === 'synced') {
            const timeStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
            lastSyncEl.textContent = `Đã đồng bộ lúc ${timeStr}`;
            lastSyncEl.style.color = '';
        } else if (status === 'error' && lastCloudError) {
            lastSyncEl.textContent = `⚠️ ${lastCloudError.code}`;
            lastSyncEl.style.color = 'var(--danger)';
        }
    }
}

// Unique client session ID to distinguish writes between multiple tabs/browsers
const CLIENT_SESSION_ID = 'client_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);

function getSafeSetKey(set, index) {
    if (set && set.title) {
        return 'set_' + (set.title || '').replace(/[^a-zA-Z0-9_\u00C0-\u024F\u1E00-\u1EFF]/g, '_').slice(0, 50);
    }
    return `set_${index}`;
}

function getStudyProgressCloudPayload() {
    const progressMap = {};
    (appData || []).forEach((set, index) => {
        if (!set || !set.title) return;
        const answers = loadStudyAnswers(index);
        const results = loadStudyResults(index);

        const hasAnswers = Array.isArray(answers) && answers.some(a => a && a.trim() !== '');
        const hasResults = Array.isArray(results) && results.some(r => r !== null && r !== undefined);

        const timeRaw = localStorage.getItem(`toeic_study_time_${index}`);
        const updatedAt = timeRaw ? parseInt(timeRaw, 10) : Date.now();

        const safeKey = getSafeSetKey(set, index);
        if (hasAnswers || hasResults) {
            progressMap[safeKey] = {
                title: set.title,
                setIndex: index,
                answers: answers,
                results: results,
                updatedAt: updatedAt
            };
        } else if (timeRaw) {
            // Explicitly cleared
            progressMap[safeKey] = {
                title: set.title,
                setIndex: index,
                answers: [],
                results: [],
                updatedAt: updatedAt
            };
        }
    });

    const phraseStore = loadPhraseAiStore();
    if (hasPhraseAiStoreData(phraseStore)) {
        progressMap.__phraseAiStore = phraseStore;
    }

    return progressMap;
}

function applyCloudStudyProgress(cloudProgress) {
    if (!cloudProgress || typeof cloudProgress !== 'object') return false;

    let hasUpdatedAnySet = false;

    (appData || []).forEach((set, index) => {
        if (!set || !set.title) return;
        const safeKey = getSafeSetKey(set, index);
        const cloudSetData = cloudProgress[safeKey] || 
                             cloudProgress[set.title.trim()] || 
                             Object.values(cloudProgress).find(item => item && item.title === set.title) ||
                             cloudProgress[`set_${index}`];
        if (!cloudSetData) return;

        const localAnswers = loadStudyAnswers(index);
        const localResults = loadStudyResults(index);

        const localHasData = (Array.isArray(localAnswers) && localAnswers.some(a => a && a.trim() !== '')) ||
                             (Array.isArray(localResults) && localResults.some(r => r !== null && r !== undefined));

        const cloudHasData = (Array.isArray(cloudSetData.answers) && cloudSetData.answers.some(a => a && a.trim() !== '')) ||
                             (Array.isArray(cloudSetData.results) && cloudSetData.results.some(r => r !== null && r !== undefined));

        const localTimeRaw = localStorage.getItem(`toeic_study_time_${index}`);
        const localTime = localTimeRaw ? parseInt(localTimeRaw, 10) : 0;
        const cloudTime = cloudSetData.updatedAt || 0;

        let shouldApplyCloud = false;

        // Case A: Local is empty but Cloud has answers -> Adopt from Cloud
        if (!localHasData && cloudHasData) {
            shouldApplyCloud = true;
        }
        // Case B: Both have answers, but Cloud is newer -> Adopt from Cloud
        else if (localHasData && cloudHasData && cloudTime > localTime) {
            shouldApplyCloud = true;
        }
        // Case C: Cloud was explicitly cleared newer than local -> Adopt from Cloud
        else if (localHasData && !cloudHasData && cloudTime > localTime) {
            shouldApplyCloud = true;
        }

        if (shouldApplyCloud) {
            saveStudyAnswers(index, cloudSetData.answers || [], false);
            saveStudyResults(index, cloudSetData.results || [], false);
            if (cloudTime > 0) {
                localStorage.setItem(`toeic_study_time_${index}`, cloudTime.toString());
            }
            hasUpdatedAnySet = true;
        }
    });

    if (cloudProgress.__phraseAiStore && typeof cloudProgress.__phraseAiStore === 'object') {
        if (mergeCloudPhraseAiStore(cloudProgress.__phraseAiStore)) {
            hasUpdatedAnySet = true;
        }
    }

    return hasUpdatedAnySet;
}

function attachCloudRealtimeListener(user) {
    if (!firestoreDb || !user) return;

    if (cloudUnsubscribeListener) {
        cloudUnsubscribeListener();
        cloudUnsubscribeListener = null;
    }

    isCloudListenerHealthy = false;
    setSyncStatus('syncing', 'Đang tải Cloud...');

    const userDocRef = firestoreDb.collection('users').doc(user.uid);

    cloudUnsubscribeListener = userDocRef.onSnapshot(async (docSnapshot) => {
        isCloudListenerHealthy = true;
        if (!docSnapshot.exists) {
            // First time this user logs in: Push existing local data to cloud (excluding samples)
            console.log('[Firebase Cloud] Tài khoản mới, đang lưu dữ liệu hiện tại lên Cloud...');
            setSyncStatus('syncing', 'Khởi tạo Cloud...');
            appData = (appData || []).filter(s => !isSamplePresetTitle(s.title));
            folderData = normalizeFolderData(folderData).filter(f => f.name !== 'TOEIC Căn Bản' && f.name !== 'Môi trường công sở');
            await triggerCloudSync(true);
        } else {
            const cloudData = docSnapshot.data();
            if (cloudData) {
                // Only skip re-rendering if THIS EXACT client/tab made the write recently
                const isOurOwnWrite = (cloudData.lastSyncClientId === CLIENT_SESSION_ID) && 
                                      (Date.now() - (cloudData.updatedAt || 0) < 3000);
                if (isOurOwnWrite && !isInitialCloudLoad) {
                    setSyncStatus('synced', 'Đã đồng bộ');
                    return;
                }
                syncFromCloudSourceOfTruth(cloudData);
            }
        }
        isInitialCloudLoad = false;
    }, (error) => {
        isCloudListenerHealthy = false;
        console.error('[Firebase Snapshot Error]', error);
        recordCloudError('Đọc & lắng nghe dữ liệu Cloud', error);
    });
}

function syncFromCloudSourceOfTruth(cloudData) {
    // Cloud is the Single Source of Truth
    let cleanCloudSets = Array.isArray(cloudData.appData) ? cloudData.appData : [];
    const originalCount = cleanCloudSets.length;
    // Filter out any default sample sets if they accidentally synced
    cleanCloudSets = cleanCloudSets.filter(s => !isSamplePresetTitle(s.title));

    let cleanCloudFolders = Array.isArray(cloudData.folderData) ? cloudData.folderData : [];
    cleanCloudFolders = cleanCloudFolders.filter(f => f.name !== 'TOEIC Căn Bản' && f.name !== 'Môi trường công sở');
    cleanCloudFolders = normalizeFolderData(cleanCloudFolders);

    appData = cleanCloudSets;
    folderData = cleanCloudFolders;

    localStorage.setItem('toeicAppData', JSON.stringify(appData));
    localStorage.setItem('toeicFolderData', JSON.stringify(folderData));

    // Synchronize study progress across devices & browsers
    if (cloudData.studyProgress && typeof cloudData.studyProgress === 'object') {
        applyCloudStudyProgress(cloudData.studyProgress);
    } else {
        // If Cloud has no studyProgress yet, but local HAS study progress:
        // Automatically seed the cloud with local progress
        const localPayload = getStudyProgressCloudPayload();
        if (Object.keys(localPayload).length > 0) {
            console.log('[Firebase Cloud] Local có tiến độ bài làm, tự động đẩy lên Cloud...');
            triggerCloudSync(true);
        }
    }

    console.log('[Firebase Cloud] Đã đồng bộ dữ liệu sạch từ Cloud Firestore.');
    setSyncStatus('synced', 'Đã đồng bộ');

    // If cloud had polluted sample sets, clean the cloud document permanently
    if (cleanCloudSets.length !== originalCount) {
        console.log('[Firebase Cloud] Tự động xóa các học phần mẫu cũ khỏi Cloud Firestore...');
        triggerCloudSync(true);
    }

    if (currentView === 'library') {
        renderLibrary();
    } else if (currentView === 'detail') {
        renderSetDetail();
    }
}

function triggerCloudSync(immediate = false) {
    if (!currentUser || !firestoreDb) return Promise.resolve({ ok: false, skipped: true });

    if (cloudSyncTimeout) {
        clearTimeout(cloudSyncTimeout);
        cloudSyncTimeout = null;
    }

    const doSync = async () => {
        try {
            setSyncStatus('syncing', 'Đang lưu Cloud...');
            const userDocRef = firestoreDb.collection('users').doc(currentUser.uid);
            const studyProgressPayload = getStudyProgressCloudPayload();

            // Strip any undefined fields so Firestore set() never throws invalid-argument
            const safePayload = JSON.parse(JSON.stringify({
                appData: appData || [],
                folderData: folderData || [],
                studyProgress: studyProgressPayload || {},
                updatedAt: Date.now(),
                userEmail: currentUser.email || '',
                lastSyncClientId: CLIENT_SESSION_ID,
                lastSyncBy: navigator.userAgent || ''
            }));

            await userDocRef.set(safePayload, { merge: true });
            setSyncStatus('synced', 'Đã đồng bộ');
            return { ok: true };
        } catch (error) {
            console.error('[Cloud Sync Error]', error);
            recordCloudError('Ghi dữ liệu lên Cloud', error);
            return { ok: false, error };
        }
    };

    if (immediate) {
        return doSync();
    } else {
        setSyncStatus('syncing', 'Chờ lưu...');
        cloudSyncTimeout = setTimeout(() => {
            doSync();
        }, 1200);
        return Promise.resolve({ ok: true, scheduled: true });
    }
}

window.handleSyncPillClick = function() {
    if (lastCloudError) {
        openCloudDiagnosticModal();
    } else {
        forceManualCloudSync();
    }
};

async function forceManualCloudSync() {
    if (!currentUser) {
        alert("Vui lòng bấm 'Đăng nhập' bằng tài khoản Google để bật tính năng đồng bộ đám mây!");
        return { ok: false };
    }

    const dropdown = document.getElementById('userDropdownMenu');
    if (dropdown) dropdown.style.display = 'none';

    if (!isCloudListenerHealthy || !cloudUnsubscribeListener) {
        attachCloudRealtimeListener(currentUser);
    }

    const res = await triggerCloudSync(true);
    if (res && res.ok) {
        showToast("✅ Đã đồng bộ dữ liệu lên Cloud thành công!");
        const diagModal = document.getElementById('cloudDiagnosticModal');
        if (diagModal && diagModal.style.display !== 'none') {
            renderCloudDiagnosticBody();
        }
    } else {
        openCloudDiagnosticModal();
    }
    return res;
}

function renderCloudDiagnosticBody() {
    const bodyEl = document.getElementById('cloudDiagBody');
    const titleEl = document.getElementById('cloudDiagTitle');
    if (!bodyEl) return;

    const uid = currentUser?.uid || '(Chưa đăng nhập)';
    const email = currentUser?.email || '(Không có)';
    const rulesConsoleUrl = 'https://console.firebase.google.com/project/vocab-master-460c7/firestore/rules';

    if (!lastCloudError && currentUser && isCloudListenerHealthy) {
        if (titleEl) titleEl.textContent = '☁️ Trạng thái Cloud Firestore: Hoạt động tốt';
        bodyEl.innerHTML = `
            <div class="cloud-diag-alert ok-alert">
                ✅ <strong>Kết nối Cloud Firestore ổn định!</strong> Dữ liệu học phần, thư mục và tiến độ học của bạn đang được đồng bộ hai chiều bình thường.
            </div>
            <div class="cloud-diag-meta">
                <div class="cloud-diag-meta-item">
                    <span class="meta-lbl">Tài khoản Google</span>
                    <strong>${escapeHtml(email)}</strong>
                </div>
                <div class="cloud-diag-meta-item">
                    <span class="meta-lbl">User UID</span>
                    <code>${escapeHtml(uid)}</code>
                </div>
                <div class="cloud-diag-meta-item">
                    <span class="meta-lbl">Trạng thái Realtime</span>
                    <strong style="color: var(--success);">Đang kết nối</strong>
                </div>
            </div>
        `;
        return;
    }

    const err = lastCloudError || {
        code: !currentUser ? 'not-signed-in' : 'disconnected',
        title: !currentUser ? 'Chưa đăng nhập tài khoản Google' : 'Chưa thiết lập kết nối lắng nghe Cloud',
        hint: !currentUser ? 'Hãy đăng nhập Google để đồng bộ dữ liệu.' : 'Bấm "Thử kết nối lại Cloud" bên dưới để kiểm tra kết nối.',
        rawMessage: '',
        operation: 'Kiểm tra trạng thái'
    };

    if (titleEl) titleEl.textContent = '🔴 Chi tiết Lỗi đồng bộ Cloud';

    const isPermissionError = err.code === 'permission-denied';
    const isAuthError = err.code === 'unauthenticated' || err.code === 'not-signed-in';

    let extraHelpHtml = '';
    if (isPermissionError) {
        extraHelpHtml = `
            <div class="cloud-rules-card">
                <div class="flex-between" style="flex-wrap: wrap; gap: 8px;">
                    <strong style="font-size: 13.5px; color: var(--text-main);">🛠️ Cách khắc phục lỗi Hết hạn Rules Test Mode (mất 15 giây):</strong>
                    <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                        <button type="button" class="btn btn-outline btn-sm" onclick="copyFirestoreRulesSnippet()">📋 Copy Rules chuẩn</button>
                        <a href="${rulesConsoleUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Mở Firebase Rules ↗</a>
                    </div>
                </div>
                <ol class="cloud-rules-steps">
                    <li>Bấm nút <strong>Mở Firebase Rules ↗</strong> ở trên (hoặc vào Firebase Console &rarr; project <code>vocab-master-460c7</code> &rarr; <strong>Firestore Database</strong> &rarr; tab <strong>Rules</strong>).</li>
                    <li>Mặc định Rules <em>Test Mode</em> chỉ có hiệu lực <strong>30 ngày</strong> (hết hạn sau 21/11/2026). Hãy thay toàn bộ nội dung bằng đoạn Rule bảo mật vĩnh viễn bên dưới:</li>
                    <li>Bấm <strong>Publish</strong> trên Firebase Console, sau đó quay lại đây bấm <strong>🔄 Thử kết nối lại Cloud</strong> (dữ liệu hiện tại trên máy bạn vẫn an toàn 100%).</li>
                </ol>
                <pre class="cloud-rules-pre" id="firestoreRulesCodePre">${escapeHtml(RECOMMENDED_FIRESTORE_RULES)}</pre>
            </div>
        `;
    } else if (isAuthError) {
        extraHelpHtml = `
            <div class="cloud-rules-card">
                <p style="font-size: 13px; color: var(--text-muted); margin-bottom: 10px;">
                    Phiên đăng nhập Google có thể đã hết hạn. Hãy bấm nút bên dưới để đăng nhập lại (dữ liệu trên máy sẽ được giữ nguyên nếu bạn đăng nhập lại trước khi đăng xuất, hoặc hãy <strong>Tải bản sao lưu JSON</strong> trước cho an toàn).
                </p>
                <button type="button" class="btn btn-primary btn-sm" onclick="loginWithGoogle()">🔑 Đăng nhập lại Google</button>
            </div>
        `;
    }

    bodyEl.innerHTML = `
        <div class="cloud-diag-alert">
            <div style="font-weight: 700; margin-bottom: 4px;">❌ ${escapeHtml(err.title)}</div>
            <div>${escapeHtml(err.hint)}</div>
            ${err.rawMessage ? `<div style="margin-top: 6px; font-size: 11.5px; opacity: 0.85;">Chi tiết kỹ thuật: <code>${escapeHtml(err.rawMessage)}</code></div>` : ''}
        </div>
        <div class="cloud-diag-meta">
            <div class="cloud-diag-meta-item">
                <span class="meta-lbl">Tài khoản</span>
                <strong>${escapeHtml(email)}</strong>
            </div>
            <div class="cloud-diag-meta-item">
                <span class="meta-lbl">Mã lỗi Firebase</span>
                <code style="color: var(--danger);">${escapeHtml(err.code)}</code>
            </div>
            <div class="cloud-diag-meta-item">
                <span class="meta-lbl">Thao tác bị lỗi</span>
                <strong>${escapeHtml(err.operation || 'Sync')}</strong>
            </div>
        </div>
        ${extraHelpHtml}
    `;
}

window.openCloudDiagnosticModal = function() {
    const dropdown = document.getElementById('userDropdownMenu');
    if (dropdown) dropdown.style.display = 'none';
    renderCloudDiagnosticBody();
    const modal = document.getElementById('cloudDiagnosticModal');
    if (modal) modal.style.display = 'flex';
};

window.closeCloudDiagnosticModal = function() {
    const modal = document.getElementById('cloudDiagnosticModal');
    if (modal) modal.style.display = 'none';
};

window.handleCloudModalBackdropClick = function(event) {
    if (event && event.target && event.target.id === 'cloudDiagnosticModal') {
        closeCloudDiagnosticModal();
    }
};

window.copyFirestoreRulesSnippet = function() {
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(RECOMMENDED_FIRESTORE_RULES).then(() => {
            showToast('📋 Đã copy Firebase Rules chuẩn vào khay nhớ tạm!');
        }).catch(() => {
            showToast('⚠️ Hãy bôi đen và Ctrl+C đoạn code Rules ở khung dưới.');
        });
    } else {
        showToast('⚠️ Hãy bôi đen và Ctrl+C đoạn code Rules ở khung dưới.');
    }
};

window.reconnectCloudSync = async function() {
    if (!currentUser || !firestoreDb) {
        alert('Vui lòng đăng nhập tài khoản Google trước khi kết nối lại Cloud.');
        return;
    }

    const btn = document.getElementById('btnReconnectCloud');
    if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ Đang kiểm tra lại...';
    }

    try {
        attachCloudRealtimeListener(currentUser);
        const res = await triggerCloudSync(true);
        renderCloudDiagnosticBody();
        if (res && res.ok) {
            showToast('✅ Kết nối và đồng bộ Cloud đã hoạt động bình thường trở lại!');
        } else {
            showToast('❌ Vẫn chưa kết nối được Cloud. Hãy xem hướng dẫn trong bảng chẩn đoán.');
        }
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = '🔄 Thử kết nối lại Cloud';
        }
    }
};

// Auto re-check and sync on Tab Resume / Visibility Change (for Edge Workspace sleeping tabs)
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && currentUser && firestoreDb) {
        if (!isCloudListenerHealthy || !cloudUnsubscribeListener) {
            attachCloudRealtimeListener(currentUser);
        }
        const userDocRef = firestoreDb.collection('users').doc(currentUser.uid);
        userDocRef.get().then(docSnapshot => {
            if (docSnapshot.exists) {
                const cloudData = docSnapshot.data();
                if (cloudData) {
                    const isOurOwnWrite = (cloudData.lastSyncClientId === CLIENT_SESSION_ID) && 
                                          (Date.now() - (cloudData.updatedAt || 0) < 3000);
                    if (!isOurOwnWrite) {
                        syncFromCloudSourceOfTruth(cloudData);
                    }
                }
            }
        }).catch(err => {
            console.warn('[Firebase Cloud Resume Error]', err);
            recordCloudError('Đọc dữ liệu khi quay lại tab', err);
        });
    }
});

window.addEventListener('focus', () => {
    if (currentUser && firestoreDb) {
        if (currentView === 'detail' && currentSetTab === 'study') {
            updateStudyStats();
        }
    }
});

// Khởi chạy kết nối Firebase
initFirebaseService();
