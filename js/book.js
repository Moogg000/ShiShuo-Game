(function () {
    // 《世说》编书人：共享状态、数据加载与通用工具模块。
    // 自持存档（localStorage: shishuo-book-v1），不依赖其他玩法模块。
    var STORAGE_KEY = 'shishuo-book-v1';

    // 记录模式 → 中文标记（全流程统一）
    var MODE_MARKS = {
        record: '直书',
        euphemism: '微词',
        cut: '削事存言',
        demoted: '降门',
        omit: '留白'
    };

    function freshState() {
        return {
            version: 1,
            name: '无名客',
            originDone: false,
            axes: { lijiao: 0, qingli: 0, kuangshen: 0 },
            initialAxes: null,
            chapter: 2,
            eventIndex: 0,
            records: [],
            pressure: 0,
            finale: null,
            badEnd: null,
            reliefUsed: false,
            confidantLost: false,
            rivalTurned: false,
            lockedGates: []
        };
    }

    function readState() {
        try {
            var raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return null;
            var state = JSON.parse(raw);
            if (!state || state.version !== 1) return null;
            // 损坏存档（章节越界）视为无效，交由各页重新开局的引导
            if (typeof state.chapter !== 'number' || state.chapter < 2 || state.chapter > 5) return null;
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

    // 数据校验：内容扩展时及早发现引用缺失（仅告警，不阻断游戏）
    function validateData(data) {
        var problems = [];
        var gateIds = {};
        (data.gates || []).forEach(function (g) { gateIds[g.id] = true; });
        var sageIds = {};
        (data.sages || []).forEach(function (s) { sageIds[s.id] = true; });
        var eventIds = {};
        (data.events || []).forEach(function (ev) { eventIds[ev.id] = true; });
        (data.events || []).forEach(function (ev) {
            (ev.suggested_gates || []).forEach(function (gid) {
                if (!gateIds[gid]) problems.push('事件 ' + ev.id + ' 建议门不存在: ' + gid);
            });
            (ev.choices || []).forEach(function (choice, index) {
                if (choice.aftermath && choice.aftermath.sage && !sageIds[choice.aftermath.sage]) {
                    problems.push('事件 ' + ev.id + ' 选择 ' + index + ' 名士不存在: ' + choice.aftermath.sage);
                }
            });
        });
        (data.chapters || []).forEach(function (chapter) {
            (chapter.events || []).forEach(function (eid) {
                if (!eventIds[eid]) problems.push('章节 ' + chapter.id + ' 事件不存在: ' + eid);
            });
        });
        var p = data.pressure || {};
        (p.heavyGates || []).concat(p.demoteGates || []).forEach(function (gid) {
            if (!gateIds[gid]) problems.push('pressure 门不存在: ' + gid);
        });
        if (problems.length) console.warn('数据校验发现问题：\n' + problems.join('\n'));
        return problems;
    }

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
            validateData(data);
            return data;
        });
        // 失败时清空缓存，允许下次调用重试
        dataPromise.catch(function () { dataPromise = null; });
        return dataPromise;
    }

    function clampAxis(value) {
        var num = Number(value) || 0;
        return Math.max(-3, Math.min(3, num));
    }

    // DOM 片段助手：把一段 HTML 字符串转成单个元素节点
    function el(html) {
        var template = document.createElement('template');
        template.innerHTML = html.trim();
        return template.content.firstElementChild;
    }

    // HTML 转义：玩家名等动态内容插入 HTML 前使用
    function escapeHTML(value) {
        return String(value === undefined || value === null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // 对话条（beat）节点：origin 开场与 journey 终章共用
    function beatNode(beat) {
        var isNarration = beat.speaker === '旁白';
        return el('<div class="beat' + (isNarration ? ' narration' : '') + '">'
            + '<span class="speaker">' + beat.speaker + (isNarration ? '' : ' 曰') + '</span>'
            + '<p>' + beat.text + '</p></div>');
    }

    // 轴线坐标（-3..3）→ 百分比（8%..92%），全流程统一
    function axisPercent(value) {
        return 50 + (clampAxis(value) / 3) * 42;
    }

    // 坐标轴行 HTML：origin 结果页 / journey 侧栏 / ending 网页共用。
    // options.desc 传入时显示 .axis-desc（左右文案由调用方给定，保留各处差异）。
    function axisRow(axis, value, options) {
        options = options || {};
        var html = '<div class="axis-row">';
        if (options.name !== false) {
            html += '<div class="axis-name">' + axis.name + '</div>';
        }
        html += '<div class="axis-bar"><i style="left:' + axisPercent(value) + '%"></i></div>'
            + '<div class="axis-labels"><span>' + axis.left.label + '</span><span>' + axis.right.label + '</span></div>';
        if (options.desc) {
            html += '<div class="axis-desc"><span>' + options.desc.left + '</span><span>' + options.desc.right + '</span></div>';
        }
        return html + '</div>';
    }

    // 注册压力阈值跨越回调（由 journey.js 注入）
    function setPressureThresholdCallback(cb) {
        pressureThresholdCallback = cb;
    }

    // 统一压力增减入口
    function addPressure(state, delta, data) {
        var oldPressure = state.pressure || 0;
        var maxPressure = (data && data.pressure && data.pressure.max) || 4;
        state.pressure = Math.max(0, Math.min(maxPressure, oldPressure + delta));

        // 跨阈值检测（3 和 4）
        var thresholds = [3, 4];
        thresholds.forEach(function (t) {
            if (oldPressure < t && state.pressure >= t && pressureThresholdCallback) {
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

    // 图鉴收集：跨周目记录已解锁的结局、刊行档、Bad End 与名士
    var COLLECTION_KEY = 'shishuo-collection-v1';
    function readCollection() {
        try {
            return JSON.parse(localStorage.getItem(COLLECTION_KEY)) || {};
        } catch (error) {
            return {};
        }
    }
    function unlockCollection(kind, id) {
        var collection = readCollection();
        collection[kind] = collection[kind] || [];
        if (id !== undefined && id !== null && collection[kind].indexOf(String(id)) === -1) {
            collection[kind].push(String(id));
            try {
                localStorage.setItem(COLLECTION_KEY, JSON.stringify(collection));
            } catch (error) {
                console.warn('图鉴保存失败：', error);
            }
        }
    }

    // 书稿分区：recorded（非留白）与 blanks（留白），结局页与 PDF 共用
    function partitionRecords(state) {
        var records = (state && state.records) || [];
        return {
            recorded: records.filter(function (record) { return record.mode !== 'omit'; }),
            blanks: records.filter(function (record) { return record.mode === 'omit'; })
        };
    }

    // 结局：书稿归门统计（仅记入的条目，含微词/削事/降门，不含留白）。
    function gateTally(state) {
        var tally = {};
        state.records.forEach(function (record) {
            if (!record.gate) return;
            if (record.mode === 'omit') return;
            tally[record.gate] = (tally[record.gate] || 0) + 1;
        });
        return tally;
    }

    function dominantGate(state, data) {
        var tally = gateTally(state);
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
        var heavyGates = (data && data.pressure && data.pressure.heavyGates) || [];
        if (pressure >= 3 && heavyGates.indexOf(gateId) !== -1) return true;
        return false;
    }

    // 应用降压选项（永久代价）
    function applyRelief(state, optionId, data) {
        var options = (data && data.pressure && data.pressure.reliefOptions) || [];
        var opt = options.find(function (o) { return o.id === optionId; });
        if (!opt) return false;

        // 风声 -1
        addPressure(state, -1, data);

        // 永久代价
        var cost = opt.permanentCost;
        if (cost.type === 'confidant_lost') {
            state.confidantLost = true;
        } else if (cost.type === 'remove_record') {
            // 由 UI 让玩家选择具体记录，这里只标记待处理
            state.pendingRecordRemoval = true;
        } else if (cost.type === 'axis_shift_and_gate_lock') {
            var delta = opt.axisDelta || {};
            Object.keys(delta).forEach(function (axisId) {
                state.axes[axisId] = clampAxis((state.axes[axisId] || 0) + delta[axisId]);
            });
            // 默认锁重门，与 heavyGates 配置保持一致
            var gateLock = opt.gateLock || (data.pressure && data.pressure.heavyGates) || [];
            gateLock.forEach(function (g) {
                if (state.lockedGates.indexOf(g) === -1) state.lockedGates.push(g);
            });
        }

        // reliefUsed 由 UI 层（journey.js 的 finishRelief）统一标记，避免重复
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

    // Bad End 变体判定：按 priority 从高到低（狂 > 情 > 名教），
    // 返回第一个满足 when 条件（条件为「或」关系）的变体。
    function getBadEndVariant(state, data) {
        var variants = (data && data.pressure && data.pressure.badEndVariants) || [];
        var axes = state.axes || {};

        function matches(cond) {
            var value = axes[cond.axis] || 0;
            if (typeof cond.gt === 'number' && !(value > cond.gt)) return false;
            if (typeof cond.lt === 'number' && !(value < cond.lt)) return false;
            return true;
        }

        var sorted = variants.slice().sort(function (a, b) {
            return (b.priority || 0) - (a.priority || 0);
        });
        for (var i = 0; i < sorted.length; i++) {
            var when = sorted[i].when || [];
            if (when.some(matches)) return sorted[i];
        }
        // 兜底：取优先级最低者
        return sorted[sorted.length - 1] || null;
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

    // 心境变迁评语：对比初始与最终轴线，返回评语（无变化时返回空串）
    function evaluateAxes(initialAxes, finalAxes) {
        var map = {
            lijiao: { pos: '你逐渐向自然靠拢，礼法不再是你心中的唯一准绳。', neg: '你越发看重名教与礼法，对人伦常理更加拘谨。' },
            qingli: { pos: '你的情感变得更为外露，不再仅以理智克制自己。', neg: '你趋向冷静克制，情感被理性更深地掩埋。' },
            kuangshen: { pos: '你变得更为锋芒毕露，不愿再默默忍耐。', neg: '你变得更加谨慎守默，不轻易对世事置喙。' }
        };
        var clauses = [];
        var hasBigChange = false;
        Object.keys(map).forEach(function (axisId) {
            var delta = (finalAxes[axisId] || 0) - (initialAxes[axisId] || 0);
            if (delta > 0) {
                clauses.push(map[axisId].pos);
                if (delta >= 2) hasBigChange = true;
            } else if (delta < 0) {
                clauses.push(map[axisId].neg);
                if (-delta >= 2) hasBigChange = true;
            }
        });
        if (clauses.length === 0) return '';
        var text = '编书期间，你的性格发生了变化：' + clauses.join(' ');
        if (hasBigChange) text += ' 这位门客在编书途中心境多变，不太专一。';
        return text;
    }

    // 编者按正文（网页结局页与 PDF 共用）
    function buildEditorNote(state, data) {
        var recorded = state.records.filter(function (record) { return record.mode !== 'omit'; });
        var blanks = state.records.filter(function (record) { return record.mode === 'omit'; });
        var zhuanClauses = recorded.map(function (record) {
            var event = eventById(data.events, record.eventId);
            var choice = event && event.choices ? event.choices[record.choiceIndex] : null;
            if (!event || !choice) return '';
            return '于《' + event.title + '》' + choice.zhuan;
        }).filter(function (clause) { return clause; });
        var dominant = dominantGate(state, data) || data.gates[0];
        var text = '门客<span class="player-name">' + escapeHTML(state.name) + '</span>，受命采魏晋轶事。所历九事，记' + recorded.length + '，'
            + (blanks.length > 0 ? '阙' + blanks.length + '，' : '无阙，')
            + '其取舍曰：' + (zhuanClauses.length > 0 ? zhuanClauses.join('；') + '。' : '未着一字。')
            + '所记之卷，以《' + dominant.name + '》为最厚——' + dominant.closing
            + (blanks.length > 0 ? '阙处不书，阙即是书。' : '');
        var hadDirect = recorded.some(function (record) {
            var event = eventById(data.events, record.eventId);
            return event && event.censored && record.mode === 'record';
        });
        if (!hadDirect) text += '通卷无一字直笔——书安全地美丽着。';
        return text;
    }

    window.Book = {
        STORAGE_KEY: STORAGE_KEY,
        MODE_MARKS: MODE_MARKS,
        beatNode: beatNode,
        axisRow: axisRow,
        partitionRecords: partitionRecords,
        escapeHTML: escapeHTML,
        validateData: validateData,
        readCollection: readCollection,
        unlockCollection: unlockCollection,
        loadData: loadData,
        freshState: freshState,
        readState: readState,
        writeState: writeState,
        clearState: clearState,
        el: el,
        clampAxis: clampAxis,
        axisPercent: axisPercent,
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
        evaluateAxes: evaluateAxes,
        buildEditorNote: buildEditorNote
    };
}());
