(function () {
    // 防止连点重复推进：继续按钮点击后立即禁用
    document.addEventListener('click', function (event) {
        var button = event.target.closest('.continue-button');
        if (button && button.isConnected && !button.disabled) button.disabled = true;
    });

    var flow = document.getElementById('flow');
    var progress = document.getElementById('journey-progress');
    var chapterSub = document.getElementById('chapter-sub');
    var chapterTitle = document.getElementById('chapter-title');
    var stagePlace = document.getElementById('stage-place');
    var stageStep = document.getElementById('stage-step');
    var manuscriptBox = document.getElementById('manuscript');
    var pressureDots = document.getElementById('pressure-dots');
    var pressureLabel = document.getElementById('pressure-label');
    var affinityMini = document.getElementById('affinity-mini');
    var axisList = document.getElementById('axis-list');
    var pressureNotes = document.getElementById('pressure-notes');

    var el = window.Book.el;
    var MODE_MARKS = window.Book.MODE_MARKS;

    var data = null;
    var state = null;
    var confidantSage = null;
    var rivalSage = null;

    function currentChapterMeta() {
        if (state.chapter === 5) return { title: data.finale.title, count: 0 };
        return data.chapters.find(function (chapter) { return chapter.id === state.chapter; });
    }

    function currentChapterEvents() {
        var chapter = currentChapterMeta();
        return (chapter && chapter.events) ? chapter.events.map(function (id) {
            return window.Book.eventById(data.events, id);
        }).filter(function (event) { return event; }) : [];
    }

    // ── 侧栏 ─────────────────────────────
    function renderRail() {
        renderManuscript();
        renderPressure();
        renderAffinity();
        renderAxes();
        renderPressureNotes();
    }

    function renderManuscript() {
        manuscriptBox.innerHTML = '';
        if (state.records.length === 0) {
            manuscriptBox.appendChild(el('<p class="ms-empty">行囊空空，尚未落笔。</p>'));
            return;
        }
        state.records.forEach(function (record, idx) {
            var event = window.Book.eventById(data.events, record.eventId);
            if (!event) return;
            var gate = record.gate ? window.Book.gateById(data.gates, record.gate) : null;
            var isBlank = record.mode === 'omit';
            var item = el('<div class="ms-item' + (isBlank ? ' ms-blank' : '') + '">'
                + '<span class="ms-title">' + event.title + '</span>'
                + '<span class="ms-gate">' + (isBlank || !gate ? '阙' : '《' + gate.name + '》') + '</span>'
                + '<span class="ms-mode">' + MODE_MARKS[record.mode] + '</span>'
                + '</div>');
            // 销毁草稿时可点击移除
            if (state.pendingRecordRemoval) {
                item.style.cursor = 'pointer';
                item.title = '点击销毁此条记录';
                item.addEventListener('click', function () {
                    window.Book.removeRecord(state, idx);
                    window.Book.writeState(state);
                    renderRail();
                });
            }
            manuscriptBox.appendChild(item);
        });
    }

    function renderPressure() {
        pressureDots.innerHTML = '';
        var max = data.pressure.max;
        for (var i = 0; i < max; i += 1) {
            pressureDots.appendChild(el('<i class="' + (i < state.pressure ? 'on' : '') + '"></i>'));
        }
        pressureLabel.textContent = data.pressure.meterLabel + ' ' + state.pressure + ' / ' + max;
    }

    function heavyGateNames() {
        var heavyGates = (data.pressure && data.pressure.heavyGates) || [];
        return heavyGates.map(function (id) {
            var gate = window.Book.gateById(data.gates, id);
            return gate ? gate.name : id;
        });
    }

    function renderPressureNotes() {
        if (!pressureNotes) return;
        pressureNotes.innerHTML = '';
        var p = state.pressure || 0;
        if (p >= 3) {
            var notes = [];
            notes.push('重门（' + heavyGateNames().join('、') + '）已锁定，不可选');
            if (state.confidantLost) notes.push('知音已隐退，不再现身');
            else notes.push('知音将隐退，不再提供后话');
            if (state.rivalTurned) notes.push('诤友已反水，化为密告者');
            else notes.push('诤友将反水，后话变为威胁/劝诫');
            pressureNotes.appendChild(el('<div class="pressure-note">' + notes.join('<br>') + '</div>'));
        } else if (p >= 2) {
            pressureNotes.appendChild(el('<div class="pressure-note">风声渐起，若再升至 3，重门将锁定、知音隐退、诤友反水</div>'));
        } else if (p >= 1) {
            pressureNotes.appendChild(el('<div class="pressure-note">风声初现，谨慎行事</div>'));
        }
    }

    function renderAffinity() {
        var match = window.Book.affinity(data.sages, state.axes);
        confidantSage = match.closest;
        rivalSage = match.farthest;
        var confidantName = state.confidantLost ? match.closest.name + '（已隐退）' : match.closest.name;
        var rivalName = state.rivalTurned ? match.farthest.name + '（已反水）' : match.farthest.name;
        affinityMini.innerHTML = '知音 <strong>' + confidantName + '</strong> 与你同调。<br>诤友 <strong>' + rivalName + '</strong> 与你道殊——路上多听他辩。';
    }

    function renderAxes() {
        if (!axisList) return;
        axisList.innerHTML = '';
        data.axes.forEach(function (axis) {
            var value = state.axes[axis.id] || 0;
            axisList.appendChild(el(window.Book.axisRow(axis, value)));
        });
    }

    function refreshHeader() {
        var chapter = currentChapterMeta();
        // 游历路线高亮
        var placeMap = { 2: 'luoyang', 3: 'shanyang', 4: 'kuaiji', 5: 'jiankang' };
        var activePlace = placeMap[state.chapter] || '';
        var nodes = document.querySelectorAll('.route-node');
        Array.prototype.forEach.call(nodes, function (node) {
            node.classList.toggle('is-active', node.getAttribute('data-place') === activePlace);
        });
        chapterSub.textContent = chapter ? chapter.title : '游历';
        chapterTitle.textContent = state.chapter === 5 ? '复命' : '在' + (chapter ? chapter.title.split('·')[1].trim() : '') + '的道上';
        var events = currentChapterEvents();
        var total = events.length || 1;
        progress.textContent = state.chapter === 5 ? '终章' : '事 ' + String(Math.min(state.eventIndex + 1, total)) + ' / ' + total;
    }

    // ── 章节推进 ─────────────────────────────
    function showChapterIntro() {
        var chapter = currentChapterMeta();
        refreshHeader();
        stagePlace.textContent = chapter.title;
        stageStep.textContent = '章首';
        flow.innerHTML = '';
        flow.appendChild(el('<div class="scene-card">'
            + '<span class="place">' + chapter.title + '</span>'
            + '<h2>' + chapter.title.split('·')[1].trim() + '</h2>'
            + '<p class="scene-text">' + chapter.intro + '</p></div>'));
        var actions = el('<div class="flow-actions"><button class="continue-button">入其境<span>→</span></button></div>');
        actions.querySelector('button').addEventListener('click', function () {
            state.eventIndex = 0;
            showEvent();
        });
        flow.appendChild(actions);
    }

    function finishChapter() {
        var oldChapter = state.chapter;
        state.chapter += 1;
        state.eventIndex = 0;

        // 第三章（山阳）结束后的风声节点
        var warning = data.pressure.warning;
        var calm = data.pressure.calmNote;
        if (warning.afterChapter === state.chapter - 1) {
            window.Book.writeState(state);
            var hit = state.pressure >= warning.minPressure;
            var note = hit ? warning : calm;
            refreshHeader();
            stageStep.textContent = '途中';
            flow.innerHTML = '';
            flow.appendChild(el('<div class="scene-card">'
                + '<span class="place">途中 · ' + warning.title + '</span>'
                + '<h2>' + (hit ? '风声' : '无事') + '</h2>'
                + '<p class="scene-text">' + note.lead + '</p>'
                + '<p class="scene-text" style="margin-top:0.8rem">' + note.text + '</p></div>'));

            // 压力≥3 时，在此节点触发机制变化（知音隐退、诤友反水、重门锁定）
            if (hit) {
                state.confidantLost = true;
                state.rivalTurned = true;
                renderRail();
            }

            // 章节末提供降压机会（仅一次）
            var actions = el('<div class="flow-actions"></div>');
            if (hit && !state.reliefUsed) {
                var btn = el('<button class="continue-button">查看应对之策<span>→</span></button>');
                btn.addEventListener('click', function () {
                    showReliefPanel();
                });
                actions.appendChild(btn);
            } else {
                var btn = el('<button class="continue-button">继续南下<span>→</span></button>');
                btn.addEventListener('click', function () {
                    if (state.chapter === 5) showFinale();
                    else showChapterIntro();
                });
                actions.appendChild(btn);
            }
            flow.appendChild(actions);
            return;
        }

        // 其他章节末（第2、4章）也提供降压机会
        if ((oldChapter === 2 || oldChapter === 4) && state.pressure >= 3 && !state.reliefUsed) {
            window.Book.writeState(state);
            showReliefPanel();
            return;
        }

        window.Book.writeState(state);
        if (state.chapter === 5) showFinale();
        else showChapterIntro();
    }

    // ── 降压面板 ─────────────────────────────
    function showReliefPanel() {
        refreshHeader();
        stageStep.textContent = '抉择';
        flow.innerHTML = '';
        flow.appendChild(el('<div class="scene-card">'
            + '<span class="place">途中 · 暂歇</span>'
            + '<h2>风声正紧，须得自处</h2>'
            + '<p class="scene-text">你感到府中的目光如芒在背。不如趁此机会，设法平息一二——但代价是什么？</p></div>'));

        var panel = el('<div class="record-panel">'
            + '<p class="record-prompt">府中的目光如芒在背。你可以设法平息一二——或拒不从命：</p>'
            + '<div class="mode-list"></div></div>');

        var modeList = panel.querySelector('.mode-list');
        var options = data.pressure.reliefOptions || [];
        options.forEach(function (opt) {
            var button = el('<button class="mode-option">'
                + '<strong>' + opt.label + '</strong><small>' + opt.desc + '</small></button>');
            button.addEventListener('click', function () {
                var success = window.Book.applyRelief(state, opt.id, data);
                if (success) finishRelief(panel, '已行。风声稍减，但代价已刻在骨上。');
            });
            modeList.appendChild(button);
        });

        // 宁死不屈：拒绝降压，直笔如故，后果自负
        var refuse = data.pressure.refuseRelief;
        if (refuse) {
            var defiant = el('<button class="mode-option">'
                + '<strong>' + refuse.label + '</strong><small>' + refuse.desc + '</small></button>');
            defiant.addEventListener('click', function () {
                finishRelief(panel, '你按住了笔。风声没有降，反而更紧了。');
            });
            modeList.appendChild(defiant);
        }

        flow.appendChild(panel);
        panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    // 降压／拒降之后的收尾：锁定选项并给出继续入口
    function finishRelief(panel, message) {
        state.reliefUsed = true;
        panel.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
        panel.appendChild(el('<p class="record-prompt" style="color:#762f27">' + message + '</p>'));
        var actions = el('<div class="flow-actions"><button class="continue-button">继续南下<span>→</span></button></div>');
        actions.querySelector('button').addEventListener('click', function () {
            window.Book.writeState(state);
            renderRail();
            if (state.chapter === 5) showFinale();
            else if (state.eventIndex >= currentChapterEvents().length) finishChapter();
            else showEvent();
        });
        panel.appendChild(actions);
    }

    // ── 事件流程：遇事 → 应对 → 后话 → 落笔 ─────────────────────────────
    function showEvent() {
        var events = currentChapterEvents();
        if (state.eventIndex >= events.length) {
            finishChapter();
            return;
        }
        var event = events[state.eventIndex];
        refreshHeader();
        stagePlace.textContent = event.place;
        stageStep.textContent = '遇事';

        flow.innerHTML = '';
        flow.appendChild(el('<div class="scene-card">'
            + '<span class="place">' + event.place + '</span>'
            + '<h2>' + event.title + '</h2>'
            + '<p class="scene-text">' + event.scene + '</p></div>'));

        // 行状原文随场景出示：编书人先读行状，再谈看法
        flow.appendChild(el('<div class="quote-block">'
            + '<span class="qlabel">行状原文 · 入书底本</span>'
            + '<p class="qtext">' + event.source + '</p>'
            + '<p class="qtrans">' + event.translation + '</p>'
            + '</div>'));

        var choiceSection = el('<div class="choice-section">'
            + '<div class="choice-heading"><div><span class="overline">你的应对</span><h3>' + event.prompt + '</h3></div><span class="choice-count">无对错 · 有立场</span></div>'
            + '<div class="choice-list">'
            + event.choices.map(function (choice, index) {
                return '<button class="choice" data-choice="' + index + '"><span>'
                    + String.fromCharCode(65 + index) + '</span><strong>' + choice.text + '</strong><i>→</i></button>';
            }).join('')
            + '</div></div>');
        Array.prototype.forEach.call(choiceSection.querySelectorAll('.choice'), function (button) {
            button.addEventListener('click', function () {
                showAftermath(event, Number(button.dataset.choice));
            });
        });
        flow.appendChild(choiceSection);
        window.scrollTo({ top: 0 });
    }

    function showAftermath(event, choiceIndex) {
        var choice = event.choices[choiceIndex];
        var aftermath = choice.aftermath;
        var sage = window.Book.sageById(data.sages, aftermath.sage);
        stageStep.textContent = '后话';

        var sceneCard = flow.querySelector('.scene-card');
        // 标记已选立场
        var chosen = flow.querySelectorAll('.choice');
        chosen.forEach(function (button, index) {
            button.disabled = true;
            if (index === choiceIndex) button.classList.add('is-correct');
        });

        // 知音/诤友分流逻辑
        var isConfidant = (confidantSage && sage.id === confidantSage.id);
        var isRival = (rivalSage && sage.id === rivalSage.id);
        var aftermathText = aftermath.text;
        var aftermathLead = aftermath.lead;
        var axisPenalty = null;

        if (state.pressure >= 3) {
            if (isConfidant && !state.confidantLost) {
                // 知音隐退
                aftermathLead = '你原指望那位知音现身，可席间空无一人——';
                aftermathText = '传来话儿：' + confidantSage.name + '已被监视，不敢再与你往来。往后的路，你得自己走。';
                state.confidantLost = true;
            } else if (isRival && !state.rivalTurned) {
                // 诤友反水
                aftermathLead = '那位诤友到了，神色却变了——';
                aftermathText = rivalSage.name + '冷冷道："识时务者为俊杰。王府眼线遍布，你再写下去，别怪我不念旧交。"';
                state.rivalTurned = true;
                // 轴线惩罚：向名教/理/慎各 -1
                axisPenalty = { lijiao: -1, qingli: -1, kuangshen: -1 };
            }
        }

        var card = el('<div class="aftermath-card">'
            + '<div class="aftermath-head"><div class="portrait"><span>' + sage.name.charAt(0) + '</span></div>'
            + '<div class="who"><h3>' + sage.name + (sage.zi ? ' · ' + sage.zi : '') + '</h3><span class="role">' + sage.gate + '篇人物</span></div></div>'
            + '<p class="lead">' + aftermathLead + '</p>'
            + '<p class="say">' + aftermathText + '</p>'
            + '<blockquote><p>' + aftermath.quote + '</p><small>' + aftermath.quoteSource + ' —— ' + aftermath.quoteTrans + '</small></blockquote>'
            + '</div>');
        sceneCard.parentNode.insertBefore(card, sceneCard.nextSibling);

        // 右侧栏备注轴线变化
        if (axisPenalty) {
            Object.keys(axisPenalty).forEach(function (axisId) {
                state.axes[axisId] = window.Book.clampAxis((state.axes[axisId] || 0) + axisPenalty[axisId]);
            });
            renderRail();
        }

        var recordPanel = buildRecordPanel(event, choiceIndex);
        card.parentNode.insertBefore(recordPanel, card.nextSibling);
        card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function buildRecordPanel(event, choiceIndex) {
        var recordConfig = data.eventsData.record;
        var config = event.censored ? recordConfig.censored : recordConfig.normal;
        var panel = el('<div class="record-panel">'
            + '<p class="record-prompt">' + config.prompt + '</p>'
            + '<div class="mode-list"></div>'
            + '</div>');

        var modeList = panel.querySelector('.mode-list');
        var modes = [];
        if (event.censored) {
            modes = [
                { mode: 'record', label: config.recordLabel, desc: config.recordDesc },
                { mode: 'euphemism', label: config.euphemismLabel, desc: config.euphemismDesc },
                { mode: 'cut', label: config.cutLabel, desc: config.cutDesc },
                { mode: 'omit', label: config.omitLabel, desc: config.omitDesc }
            ];
        } else {
            modes = [
                { mode: 'record', label: config.recordLabel, desc: '具书其事，原文入卷。' },
                { mode: 'omit', label: config.omitLabel, desc: '此事不取，另待他篇。' }
            ];
        }

        modes.forEach(function (item) {
            var button = el('<button class="mode-option">'
                + '<strong>' + item.label + '</strong><small>' + item.desc + '</small></button>');
            button.addEventListener('click', function () {
                pickGate(panel, event, choiceIndex, item.mode);
            });
            modeList.appendChild(button);
        });
        return panel;
    }

    function pickGate(panel, event, choiceIndex, mode) {
        if (mode === 'omit') {
            commitRecord(event, choiceIndex, mode, null, panel);
            return;
        }
        if (panel.dataset.picking === '1') return;
        panel.dataset.picking = '1';
        panel.querySelectorAll('.mode-option').forEach(function (button) { button.disabled = true; });
        var gatePromptText = data.eventsData.record.gatePrompt;
        var picker = el('<div class="gate-pick"><p class="record-prompt" style="margin:0 0 0.6rem">' + gatePromptText + '</p></div>');
        var available = 0;
        var suggested = event.suggested_gates || [];
        data.gates.forEach(function (gate) {
            var locked = window.Book.isGateLocked(state, data, gate.id);
            if (!locked) available += 1;
            var isSuggested = suggested.indexOf(gate.id) !== -1;
            var button = el('<button class="gate-option' + (locked ? ' locked' : '') + (isSuggested ? ' suggested' : '') + '"' + (locked ? ' disabled' : '') + '>'
                + '<strong>《' + gate.name + '》</strong><small>' + gate.figures + (isSuggested ? ' · 建议' : '') + (locked ? ' · 风声太紧，暂不可入' : '') + '</small></button>');
            if (!locked) {
                button.addEventListener('click', function () {
                    commitRecord(event, choiceIndex, mode, gate.id, panel);
                });
            }
            picker.appendChild(button);
        });
        if (available === 0) {
            picker.appendChild(el('<p class="record-prompt" style="color:#762f27">无处落笔，只得不记。</p>'));
            var skip = el('<button class="continue-button">留白<span>→</span></button>');
            skip.addEventListener('click', function () {
                commitRecord(event, choiceIndex, 'omit', null, panel);
            });
            picker.appendChild(skip);
        }
        panel.querySelector('.mode-list').hidden = true;
        panel.querySelector('.record-prompt').hidden = true;
        panel.appendChild(picker);
    }

    function commitRecord(event, choiceIndex, mode, gateId, panel) {
        var record = { eventId: event.id, choiceIndex: choiceIndex, mode: mode, gate: gateId };
        state.records.push(record);

        var choice = event.choices[choiceIndex];
        Object.keys(choice.axes || {}).forEach(function (axisId) {
            state.axes[axisId] = window.Book.clampAxis((state.axes[axisId] || 0) + choice.axes[axisId]);
        });

        var pressureDelta = 0;
        if (event.censored) {
            pressureDelta = data.eventsData.record.pressureLabels[mode] || 0;
            window.Book.addPressure(state, pressureDelta, data);
        }

        // 锁定按钮
        panel.querySelectorAll('button').forEach(function (button) { button.disabled = true; });

        var gate = gateId ? window.Book.gateById(data.gates, gateId) : null;
        var note = mode === 'omit'
            ? '此页留白。'
            : (gate ? '已记入《' + gate.name + '》。' : '已记入。');
        if (pressureDelta > 0) note += ' 风声 +' + pressureDelta + '。';

        var actions = el('<div class="flow-actions"><p class="record-prompt">' + note + '</p>'
            + '<button class="continue-button">' + nextLabel() + '<span>→</span></button></div>');
        actions.querySelector('button').addEventListener('click', function () {
            state.eventIndex += 1;
            window.Book.writeState(state);
            renderRail();
            showEvent();
        });
        panel.appendChild(actions);
        renderRail();
    }

    function nextLabel() {
        var events = currentChapterEvents();
        if (state.eventIndex + 1 < events.length) return '遇下一事';
        if (state.chapter < 4) return '离此地，往前去';
        return '南下归建康';
    }

    // ── 终章：复命 ─────────────────────────────
    function showFinale() {
        refreshHeader();
        stagePlace.textContent = '建康 · 临川王园';
        stageStep.textContent = '复命';
        flow.innerHTML = '';
        var finale = data.finale;

        flow.appendChild(el('<div class="scene-card">'
            + '<span class="place">' + finale.title + '</span>'
            + '<h2>复命</h2>'
            + '<p class="scene-text">' + finale.intro + '</p></div>'));

        var beatsBox = el('<div style="margin-top:1.4rem"></div>');
        flow.appendChild(beatsBox);

        var actionsBox = el('<div class="flow-actions"></div>');
        flow.appendChild(actionsBox);

        var beatIndex = 0;
        function nextBeat() {
            if (beatIndex < finale.beats.length) {
                var beat = finale.beats[beatIndex];
                beatIndex += 1;
                beatsBox.appendChild(window.Book.beatNode(beat));
                actionsBox.innerHTML = '';
                var button = el('<button class="continue-button">继续<span>→</span></button>');
                button.addEventListener('click', nextBeat);
                actionsBox.appendChild(button);
                return;
            }
            // Beats 结束后，检查是否需要处置直笔
            checkBadEndTrigger();
        }
        nextBeat();
    }

    // 找到一条仍可处置的敏感直笔记录（mode 为 record）
    function findCensorTarget() {
        return state.records.find(function (record) {
            var event = window.Book.eventById(data.events, record.eventId);
            return event && event.censored && record.mode === 'record';
        }) || null;
    }

    function triggerBadEnd() {
        state.badEnd = window.Book.getBadEndVariant(state, data);
        state.finale = state.finale || {};
        state.finale.fate = 'badend';
        window.Book.writeState(state);
        window.location.href = 'ending.html';
    }

    function checkBadEndTrigger() {
        // 压力达到处置阈值且仍有敏感直笔：必须先处置直笔
        var deleteMin = (data.finale.requestDelete && data.finale.requestDelete.minPressure) || 4;
        if (state.pressure >= deleteMin && findCensorTarget()) {
            decideDeletion();
            return;
        }
        decideSubmission();
    }

    // 处置抉择：逐条处置敏感直笔；拒绝处置 → Bad End
    function decideDeletion() {
        var request = data.finale.requestDelete;
        var target = findCensorTarget();
        if (state.pressure < request.minPressure || !target) {
            decideSubmission();
            return;
        }

        var panel = el('<div class="record-panel">'
            + '<p class="record-prompt">' + request.lead + '</p>'
            + '<p class="record-prompt" style="color:#762f27">' + request.prompt + '</p>'
            + '<div class="mode-list"></div></div>');
        var modeList = panel.querySelector('.mode-list');

        request.options.forEach(function (option) {
            var button = el('<button class="mode-option">'
                + '<strong>' + option.label + '</strong><small>' + option.desc + '</small></button>');
            button.addEventListener('click', function () {
                applyDeletion(target, option.mode);
                panel.querySelectorAll('button').forEach(function (item) { item.disabled = true; });
                if (findCensorTarget()) {
                    // 移除已处置面板，避免旧按钮残留
                    panel.remove();
                    decideDeletion();
                } else {
                    panel.remove();
                    decideSubmission();
                }
            });
            modeList.appendChild(button);
        });

        // 拒绝处置：直笔一字不改，必招大祸
        var refuse = el('<button class="mode-option">'
            + '<strong>拒绝处置，原稿呈上</strong><small>直笔一字不改。此举必招大祸。</small></button>');
        refuse.addEventListener('click', triggerBadEnd);
        modeList.appendChild(refuse);

        flow.appendChild(panel);
        panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    function applyDeletion(record, mode) {
        record.mode = mode;
        var event = window.Book.eventById(data.events, record.eventId);
        var demoteGates = (data.pressure && data.pressure.demoteGates) || [];
        if (mode === 'demoted') {
            if (demoteGates.length === 0) {
                var heavyGates = (data.pressure && data.pressure.heavyGates) || [];
                demoteGates = data.gates.filter(function (gate) {
                    return heavyGates.indexOf(gate.id) === -1;
                }).map(function (gate) { return gate.id; });
            }
            record.gate = demoteGates.find(function (gateId) {
                return event.suggested_gates.indexOf(gateId) !== -1;
            }) || demoteGates[0];
        }
        if (mode === 'omit') record.gate = null;
        state.finale = state.finale || {};
        state.finale.deletion = mode;
        window.Book.writeState(state);
        renderManuscript();
    }

    function decideSubmission() {
        var submission = data.finale.submission;
        var panel = el('<div class="record-panel">'
            + '<p class="record-prompt">' + submission.lead + '</p>'
            + '<p class="record-prompt" style="color:#762f27">' + submission.prompt + '</p>'
            + '<div class="mode-list"></div></div>');
        var modeList = panel.querySelector('.mode-list');
        submission.options.forEach(function (option) {
            var button = el('<button class="mode-option">'
                + '<strong>' + option.label + '</strong><small>' + option.desc + '</small></button>');
            button.addEventListener('click', function () {
                state.finale = state.finale || {};
                state.finale.fate = option.fate;
                window.Book.writeState(state);
                window.location.href = 'ending.html';
            });
            modeList.appendChild(button);
        });
        flow.appendChild(panel);
        panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    // ── 注册压力阈值回调 ─────────────────────────────
    window.Book.setPressureThresholdCallback(function (threshold, state, data) {
        if (threshold === 3) {
            // 压力跨越 3：知音隐退、诤友反水、重门锁定
            if (!state.confidantLost) state.confidantLost = true;
            if (!state.rivalTurned) state.rivalTurned = true;
            renderRail();
        }
    });

    // ── 启动 ─────────────────────────────
    window.Book.loadData().then(function (loaded) {
        data = loaded;
        state = window.Book.readState();
        if (!state || !state.originDone) {
            window.location.href = 'origin.html';
            return;
        }
        if (state.finale && state.finale.fate) {
            window.location.href = 'ending.html';
            return;
        }
        renderRail();
        if (state.chapter === 5) showFinale();
        else showEvent();
    }).catch(function (error) {
        console.error('游历数据加载失败：', error);
        flow.innerHTML = '<div class="scene-card"><p class="scene-text">数据加载失败，请通过本地服务器访问。</p>'
            + '<button class="continue-button" id="btn-retry">重试</button></div>';
        document.getElementById('btn-retry').addEventListener('click', function () { window.location.reload(); });
    });
}());
