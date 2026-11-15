(function () {
    // 《世说》编书人：新玩法的共享状态与数据加载模块。
    // 旧玩法的 state.js（风度值）保持不动，两套互不影响。
    var STORAGE_KEY = 'shishuo-book-v1';

    function freshState() {
        return {
            version: 1,
            name: '无名客',
            originDone: false,
            axes: { lijiao: 0, qingli: 0, kuangshen: 0 },
            initialAxes: null,
            closest: null,
            farthest: null,
            chapter: 2,
            eventIndex: 0,
            records: [],
            pressure: 0,
            pressureLog: [],
            finale: null,
            badEnd: null,
            reliefUsed: false,
            confidantLost: false,
            rivalTurned: false,
            lockedGates: [],
            confidantId: null,
            rivalId: null
        };
    }

    function readState() {
        try {
            var raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return null;
            var state = JSON.parse(raw);
            if (!state || state.version !== 1) return null;
            // 补齐可能缺失的字段，容忍旧档
            var fresh = freshState();
            Object.keys(fresh).forEach(function (key) {
                if (!(key in state)) state[key] = fresh[key];
            });
            // 旧存档若缺少 initialAxes，以当前轴值作为基准（视为无变化）
            if (!state.initialAxes) {
                state.initialAxes = {
                    lijiao: state.axes.lijiao || 0,
                    qingli: state.axes.qingli || 0,
                    kuangshen: state.axes.kuangshen || 0
                };
            }
            return state;
        } catch (error) {
            console.warn('书稿存档读取失败：', error);
            return null;
        }
    }

    function writeState(state) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch (error) {
            console.warn('书稿存档写入失败：', error);
        }
    }

    function clearState() {
        try {
            localStorage.removeItem(STORAGE_KEY);
        } catch (error) {
            console.warn('书稿存档清除失败：', error);
        }
    }

    function fetchJson(url) {
        return fetch(url).then(function (response) {
            if (!response.ok) throw new Error('HTTP ' + response.status + ' @ ' + url);
            return response.json();
        });
    }

    var dataPromise = null;
    var pressureThresholdCallback = null;
    function loadData() {
        if (dataPromise) return dataPromise;
        dataPromise = Promise.all([
            fetchJson('data/axes.json'),
            fetchJson('data/origin.json'),
            fetchJson('data/sages.json'),
            fetchJson('data/gates.json'),
            fetchJson('data/events.json'),
            fetchJson('data/pressure.json')
        ]).then(function (loaded) {
            var data = {
                axes: loaded[0].axes,
                origin: loaded[1],
                sages: loaded[2].sages,
                gates: loaded[3].gates,
                eventsData: loaded[4],
                pressure: loaded[5]
            };
            data.events = data.eventsData.events;
            data.chapters = data.eventsData.chapters;
            data.finale = data.eventsData.finale;
            return data;
        });
        return dataPromise;
    }

    function clampAxis(value) {
        var num = Number(value) || 0;
        return Math.max(-3, Math.min(3, num));
    }

    // 注册压力阈值跨越回调（由 journey.js 注入）
    function setPressureThresholdCallback(cb) {
        pressureThresholdCallback = cb;
    }

    // 统一压力增减入口
    function addPressure(state, delta, source, data) {
        var oldPressure = state.pressure || 0;
        var maxPressure = (data && data.pressure && data.pressure.max) || 4;
        var newPressure = Math.max(0, Math.min(maxPressure, oldPressure + delta));
        state.pressure = newPressure;
        state.pressureLog = state.pressureLog || [];
        state.pressureLog.push({ delta: delta, source: source, old: oldPressure, new: newPressure, chapter: state.chapter, eventIndex: state.eventIndex });

        // 跨阈值检测（3 和 4）
        var thresholds = [3, 4];
        thresholds.forEach(function (t) {
            if (oldPressure < t && newPressure >= t && pressureThresholdCallback) {
                pressureThresholdCallback(t, state, data);
            }
        });
    }

    // 名士亲和：玩家各轴坐标（夹在 -3..3）与名士坐标的曼哈顿距离。
    function affinity(sages, axes) {
        var scored = sages.map(function (sage) {
            var distance = Object.keys(sage.axes).reduce(function (sum, axisId) {
                var sageValue = sage.axes[axisId] || 0;
                var playerValue = clampAxis(axes[axisId] || 0);
                return sum + Math.abs(sageValue - playerValue);
            }, 0);
            return { sage: sage, distance: distance };
        });
        scored.sort(function (a, b) { return a.distance - b.distance; });
        return {
            closest: scored[0].sage,
            farthest: scored[scored.length - 1].sage
        };
    }

    // 结局：书稿归门统计（仅记入的条目，含微词/削事/降门，不含留白）。
    function gateTally(state, data) {
        var tally = {};
        state.records.forEach(function (record) {
            if (!record.gate) return;
            if (record.mode === 'omit') return;
            tally[record.gate] = (tally[record.gate] || 0) + 1;
        });
        return tally;
    }

    function dominantGate(state, data) {
        var tally = gateTally(state, data);
        var best = null;
        var bestCount = 0;
        data.gates.forEach(function (gate) {
            var count = tally[gate.id] || 0;
            if (count > bestCount) { best = gate; bestCount = count; }
        });
        return best;
    }

    function eventById(events, eventId) {
        return events.find(function (item) { return item.id === eventId; }) || null;
    }

    function sageById(sages, sageId) {
        return sages.find(function (item) { return item.id === sageId; }) || null;
    }

    function gateById(gates, gateId) {
        return gates.find(function (item) { return item.id === gateId; }) || null;
    }

    // 判定门类是否被锁定（重门在压力≥3时锁定，或永久锁定）
    function isGateLocked(state, data, gateId) {
        if (!gateId) return false;
        if (state.lockedGates && state.lockedGates.indexOf(gateId) !== -1) return true;
        var pressure = state.pressure || 0;
        var heavyGates = (data && data.pressure && data.pressure.heavyGates) || ['deren', 'fangzheng', 'yaliang'];
        if (pressure >= 3 && heavyGates.indexOf(gateId) !== -1) return true;
        return false;
    }

    // 应用降压选项（永久代价）
    function applyRelief(state, optionId, data) {
        var options = (data && data.pressure && data.pressure.reliefOptions) || [];
        var opt = options.find(function (o) { return o.id === optionId; });
        if (!opt) return false;

        // 风声 -1
        addPressure(state, -1, 'relief:' + optionId, data);

        // 永久代价
        var cost = opt.permanentCost;
        if (cost.type === 'confidant_lost') {
            state.confidantLost = true;
        } else if (cost.type === 'remove_record') {
            // 由 UI 让玩家选择具体记录，这里只标记待处理
            state.pendingRecordRemoval = true;
        } else if (cost.type === 'axis_shift_and_gate_lock') {
            var delta = opt.axisDelta || { lijiao: -1, qingli: -1, kuangshen: -1 };
            Object.keys(delta).forEach(function (axisId) {
                state.axes[axisId] = clampAxis((state.axes[axisId] || 0) + delta[axisId]);
            });
            var gateLock = opt.gateLock || [];
            gateLock.forEach(function (g) {
                if (state.lockedGates.indexOf(g) === -1) state.lockedGates.push(g);
            });
        }

        state.reliefUsed = true;
        return true;
    }

    // 移除指定记录（销毁草稿选项）
    function removeRecord(state, recordIndex) {
        if (recordIndex >= 0 && recordIndex < state.records.length) {
            state.records.splice(recordIndex, 1);
            state.pendingRecordRemoval = false;
            return true;
        }
        return false;
    }

    // 根据轴线决定 Bad End 变体（优先级：狂 > 情 > 名教）
    function getBadEndVariant(state, data) {
        var variants = (data && data.pressure && data.pressure.badEndVariants) || [];
        var axes = state.axes || { lijiao: 0, qingli: 0, kuangshen: 0 };
        var kuangshen = axes.kuangshen || 0;
        var qingli = axes.qingli || 0;
        var lijiao = axes.lijiao || 0;

        // 按优先级排序
        var sorted = variants.slice().sort(function (a, b) {
            var prio = { kuangshen: 3, qingli: 2, lijiao: 1 };
            return (prio[b.axisCondition.priority] || 0) - (prio[a.axisCondition.priority] || 0);
        });

        // 找到第一个满足阈值的
        for (var i = 0; i < sorted.length; i++) {
            var v = sorted[i];
            var axisVal = axes[v.axisCondition.priority] || 0;
            if (axisVal > v.axisCondition.threshold) {
                return v;
            }
        }
        // 兜底：返回第一个
        return sorted[0] || null;
    }

    // 根据压力获取刊行档位
    function getPublicationTier(state, data) {
        var tiers = (data && data.pressure && data.pressure.publicationTiers) || [];
        var pressure = state.pressure || 0;
        for (var i = 0; i < tiers.length; i++) {
            if (pressure <= tiers[i].maxPressure) {
                return tiers[i];
            }
        }
        return tiers[tiers.length - 1];
    }

    window.Book = {
        loadData: loadData,
        freshState: freshState,
        readState: readState,
        writeState: writeState,
        clearState: clearState,
        affinity: affinity,
        gateTally: gateTally,
        dominantGate: dominantGate,
        eventById: eventById,
        sageById: sageById,
        gateById: gateById,
        setPressureThresholdCallback: setPressureThresholdCallback,
        addPressure: addPressure,
        isGateLocked: isGateLocked,
        applyRelief: applyRelief,
        removeRecord: removeRecord,
        getBadEndVariant: getBadEndVariant,
        getPublicationTier: getPublicationTier,
        clampAxis: clampAxis
    };
}());