(function () {
    var body = document.getElementById('ending-body');
    var el = window.Book.el;

    function renderEnding(data, state) {
        // 检查是否为 Bad End
        if (state.badEnd) {
            renderBadEnd(data, state);
            return;
        }

        var parts = window.Book.partitionRecords(state);
        var recorded = parts.recorded;
        var blanks = parts.blanks;
        var match = window.Book.affinity(data.sages, state.axes);
        var closest = match.closest;
        var farthest = match.farthest;

        // 图鉴解锁
        window.Book.unlockCollection('fate', state.finale && state.finale.fate);
        window.Book.unlockCollection('pub', String(window.Book.getPublicationTier(state, data).maxPressure));
        window.Book.unlockCollection('sage', closest.id);
        window.Book.unlockCollection('sage', farthest.id);

        // ── 卷首 ──
        body.appendChild(el('<div class="scene-card">'
            + '<span class="place">临川王刘义庆 命编 · 门客<span class="player-name">' + window.Book.escapeHTML(state.name) + '</span> 撰</span>'
            + '<h2>书成</h2>'
            + '<p class="scene-text">建康的雪落下时，书稿誊清了。你把最后一卷合上，忽然想起出发那天书房里的烛火。'
            + '全书历九事，记' + recorded.length + '事，' + (blanks.length > 0 ? '阙' + blanks.length + '处。' : '无阙。') + '</p>'
            + '</div>'));

        // ── 目录 ──
        var toc = el('<div class="scene-card" style="margin-top:1.6rem">'
            + '<span class="place">目录</span><h2>你编成的书</h2><div class="toc"></div></div>');
        var tocBox = toc.querySelector('.toc');
        var emptyToc = true;
        data.gates.forEach(function (gate) {
            var items = state.records.filter(function (record) {
                return record.mode !== 'omit' && record.gate === gate.id;
            }).map(function (record) {
                var event = window.Book.eventById(data.events, record.eventId);
                return event ? event.title + '（' + window.Book.MODE_MARKS[record.mode] + '）' : '';
            }).filter(function (text) { return text; });
            if (items.length === 0) return;
            emptyToc = false;
            tocBox.appendChild(el('<div class="toc-row">'
                + '<span class="toc-gate">《' + gate.name + '》</span>'
                + '<span class="toc-items">' + items.join(' · ') + '</span>'
                + '<span class="toc-count">' + items.length + ' 则</span></div>'));
        });
        if (emptyToc) {
            tocBox.appendChild(el('<p class="ms-empty">一卷空书。你什么都没有记。这本身也是一种编法——但你确定吗？</p>'));
        }
        state.records.filter(function (record) { return record.mode === 'omit'; }).forEach(function () {
            tocBox.appendChild(el('<div class="toc-blank">此处有阙</div>'));
        });
        body.appendChild(toc);

        // ── 编者按 ──
        body.appendChild(el('<div class="editor-note"><h3>编者按</h3><p>' + window.Book.buildEditorNote(state, data) + '</p></div>'));

        // ── 名士评 ──
        var closestLine = (closest.lines && closest.lines[0]) || { text: '', trans: '', source: '' };
        var farthestLine = (farthest.lines && farthest.lines[farthest.lines.length - 1]) || { text: '', trans: '', source: '' };
        var comments = el('<div class="affinity-cards" style="margin-top:1.8rem"></div>');

        // 知音赠言：若知音已隐退
        var confidantTitle = state.confidantLost ? '昔日同调，今已陌路' : '知音赠言 · ' + closest.name;
        var confidantText = state.confidantLost
            ? '昔日同调，今已陌路。风声太紧，不敢相见。愿君珍重。'
            : closestLine.text;
        var confidantTrans = state.confidantLost
            ? '（知音因风声隐退，未留赠言）'
            : closestLine.trans + '（' + closestLine.source + '）';

        comments.appendChild(el('<div class="affinity-card">'
            + '<span class="rel">' + confidantTitle + '</span>'
            + '<h3>' + confidantText + '</h3>'
            + '<p>' + confidantTrans + '</p></div>'));

        // 诤友按语：若诤友已反水
        var rivalTitle = state.rivalTurned ? '上书弹劾 · ' + farthest.name : '诤友按语 · ' + farthest.name;
        var rivalText = state.rivalTurned
            ? '此人心术不正，笔下尽是悖谬之言，请王法处置！'
            : farthestLine.text;
        var rivalTrans = state.rivalTurned
            ? '（诤友因风声反水，上书弹劾）'
            : farthestLine.trans + '（' + farthestLine.source + '）';

        comments.appendChild(el('<div class="affinity-card far">'
            + '<span class="rel">' + rivalTitle + '</span>'
            + '<h3>' + rivalText + '</h3>'
            + '<p>' + rivalTrans + '</p></div>'));
        body.appendChild(comments);

        // ── 心境变迁：初始 vs 最终坐标轴 ──
        var initialAxes = state.initialAxes || { lijiao: 0, qingli: 0, kuangshen: 0 };
        var finalAxes = state.axes || { lijiao: 0, qingli: 0, kuangshen: 0 };
        var evalText = window.Book.evaluateAxes(initialAxes, finalAxes);
        var axisRowsHtml = '';
        data.axes.forEach(function (axis) {
            var initVal = initialAxes[axis.id] || 0;
            var finVal = finalAxes[axis.id] || 0;
            axisRowsHtml += window.Book.axisRow(axis, initVal, {
                desc: {
                    left: '初始 ' + (initVal >= 0 ? '+' : '') + initVal,
                    right: '最终 ' + (finVal >= 0 ? '+' : '') + finVal
                }
            });
        });

        var evolutionCard = el('<div class="scene-card evolution-card" style="margin-top:1.6rem">'
            + '<span class="place">心境变迁</span><h2>编者性格画像</h2>'
            + '<div class="axis-rows">' + axisRowsHtml + '</div>'
            + (evalText ? '<p class="scene-text eval-note">' + evalText + '</p>' : '<p class="scene-text">编书期间，你的性格底色保持了基本一致。</p>')
            + '</div>');
        body.appendChild(evolutionCard);

        // ── 书的命运（刊行四档）──
        var fate = renderFate(data, state);
        body.appendChild(el('<div class="fate-card">'
            + '<span class="overline">书的命运</span>'
            + '<h3>' + fate.title + '</h3>'
            + '<p>' + fate.text + '</p></div>'));

        // ── 行动 ──
        var actions = el('<div class="ending-actions">'
            + '<button id="btn-restart">焚稿，另编一卷</button>'
            + '<a href="index.html">回建康城去</a>'
            + '<button id="btn-export-pdf">另存为PDF</button>'
            + '<button id="btn-share">生成分享图</button></div>');
        actions.querySelector('#btn-restart').addEventListener('click', function () {
            window.Book.clearState();
            window.location.href = 'origin.html';
        });
        actions.querySelector('#btn-export-pdf').addEventListener('click', exportBookAsPDF);
        actions.querySelector('#btn-share').addEventListener('click', function () { shareCard(data, state); });
        body.appendChild(actions);
        renderCollection(data, state);
    }

    // 生成结局分享图（Canvas → PNG 下载）
    async function shareCard(data, state) {
        try { await document.fonts.load('500 46px "Chill Jinshu Song"'); } catch (e) {}
        try { await document.fonts.ready; } catch (e) {}
        var canvas = document.createElement('canvas');
        var W = 1080, H = 1350;
        canvas.width = W;
        canvas.height = H;
        var ctx = canvas.getContext('2d');
        var font = function (size, weight) { return (weight || 500) + ' ' + size + 'px "Chill Jinshu Song", serif'; };

        ctx.fillStyle = '#f7f0df';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#762f27';
        ctx.lineWidth = 6;
        ctx.strokeRect(48, 48, W - 96, H - 96);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(64, 64, W - 128, H - 128);

        ctx.textAlign = 'center';
        ctx.fillStyle = '#762f27';
        ctx.font = font(110, 600);
        ctx.fillText('世说新书', W / 2, 220);
        ctx.font = font(44);
        ctx.fillStyle = '#5c5042';
        var namePrefix = '门客 ';
        var nameSuffix = ' 撰';
        var prefixW = ctx.measureText(namePrefix).width;
        ctx.font = '600 44px serif';
        var nameW = ctx.measureText(state.name).width;
        ctx.font = font(44);
        var suffixW = ctx.measureText(nameSuffix).width;
        var startX = (W - (prefixW + nameW + suffixW)) / 2;
        ctx.fillText(namePrefix, startX, 300);
        ctx.font = '600 44px serif';
        ctx.fillText(state.name, startX + prefixW, 300);
        ctx.font = font(44);
        ctx.fillText(nameSuffix, startX + prefixW + nameW, 300);

        ctx.beginPath();
        ctx.moveTo(240, 350);
        ctx.lineTo(W - 240, 350);
        ctx.strokeStyle = 'rgba(118, 47, 39, 0.4)';
        ctx.lineWidth = 2;
        ctx.stroke();

        var recorded = state.records.filter(function (r) { return r.mode !== 'omit'; });
        var blanks = state.records.length - recorded.length;
        var fate = renderFate(data, state);
        var y = 480;
        ctx.font = font(46);
        ctx.fillStyle = '#342d26';
        ctx.fillText('历九事  记 ' + recorded.length + '  阙 ' + blanks, W / 2, y);
        y += 80;
        ctx.fillText('风声 ' + state.pressure + ' / ' + data.pressure.max, W / 2, y);
        y += 80;
        ctx.fillStyle = '#762f27';
        ctx.fillText('书的命运 · ' + fate.title, W / 2, y);

        var match = window.Book.affinity(data.sages, state.axes);
        y += 120;
        ctx.font = font(40);
        ctx.fillStyle = '#5c5042';
        ctx.fillText('知音 ' + match.closest.name + ' · 诤友 ' + match.farthest.name, W / 2, y);

        y += 90;
        ctx.font = font(34);
        var note = window.Book.buildEditorNote(state, data).replace(/<[^>]*>/g, '');
        var line = '', lines = [];
        for (var i = 0; i < note.length; i++) {
            line += note[i];
            if (ctx.measureText(line).width > W - 240) { lines.push(line); line = ''; }
            if (lines.length === 4) break;
        }
        if (line && lines.length < 5) lines.push(line);
        ctx.fillStyle = '#6b5d4d';
        lines.forEach(function (text, idx) { ctx.fillText(text, W / 2, y + idx * 52); });

        ctx.font = font(32);
        ctx.fillStyle = '#917e6b';
        ctx.fillText(new Date().toLocaleDateString('zh-CN'), W / 2, H - 120);

        canvas.toBlob(function (blob) {
            if (!blob) return;
            var a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = '世说新书-' + state.name + '.png';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
        });
    }

    function renderCollection(data, state) {
        var collection = window.Book.readCollection();
        var fates = ['submitted', 'hidden', 'badend'];
        var tiers = (data.pressure && data.pressure.publicationTiers) || [];
        var badends = (data.pressure && data.pressure.badEndVariants) || [];
        var sages = data.sages || [];
        var count = function (kind) { return (collection[kind] || []).length; };
        var items = [
            { n: count('fate'), total: fates.length, label: '结局命运' },
            { n: count('pub'), total: tiers.length, label: '刊行档位' },
            { n: count('badend'), total: badends.length, label: 'Bad End' },
            { n: count('sage'), total: sages.length, label: '结识名士' }
        ];
        var html = '<div class="scene-card collection-card" style="margin-top:1.6rem">'
            + '<span class="place">图鉴 · 历代门客</span><h2>你的收藏</h2>'
            + '<div class="collection-grid">'
            + items.map(function (item) {
                return '<div class="collection-item"><strong>' + item.n + ' / ' + item.total + '</strong><span>' + item.label + '</span></div>';
            }).join('')
            + '</div></div>';
        body.appendChild(el(html));
    }

    function renderBadEnd(data, state) {
        var variant = state.badEnd;
        window.Book.unlockCollection('badend', variant.id);
        window.Book.unlockCollection('fate', 'badend');
        var match = window.Book.affinity(data.sages, state.axes);
        window.Book.unlockCollection('sage', match.closest.id);
        window.Book.unlockCollection('sage', match.farthest.id);
        var title = variant.title || '绝笔';
        var lead = variant.lead || '';
        var text = variant.text || '';

        body.appendChild(el('<div class="scene-card badend-card">'
            + '<span class="place">风声尽头</span>'
            + '<h2>' + title + '</h2>'
            + '<p class="scene-text">' + lead + '</p>'
            + '<p class="scene-text" style="margin-top:1rem">' + text + '</p>'
            + '</div>'));

        // 显示最终书稿概览
        var parts = window.Book.partitionRecords(state);
        var recorded = parts.recorded;
        var blanks = parts.blanks;
        body.appendChild(el('<div class="scene-card" style="margin-top:1.6rem">'
            + '<span class="place">遗稿概览</span>'
            + '<h2>未完之书</h2>'
            + '<p class="scene-text">全书历九事，记' + recorded.length + '事，' + (blanks.length > 0 ? '阙' + blanks.length + '处。' : '无阙。') + '</p>'
            + '<p class="scene-text" style="margin-top:0.5rem;color:#762f27">风声 ' + state.pressure + ' / ' + data.pressure.max + ' · 终因直笔招祸</p>'
            + '</div>'));

        // 行动：导出 PDF、焚稿重来
        var actions = el('<div class="ending-actions">'
            + '<button id="btn-export-pdf-badend">导出此局 PDF</button>'
            + '<button id="btn-share-badend">生成分享图</button>'
            + '<button id="btn-restart-badend">焚稿，另编一卷</button></div>');
        actions.querySelector('#btn-export-pdf-badend').addEventListener('click', function () {
            exportBookAsPDF();
        });
        actions.querySelector('#btn-share-badend').addEventListener('click', function () { shareCard(data, state); });
        actions.querySelector('#btn-restart-badend').addEventListener('click', function () {
            window.Book.clearState();
            window.location.href = 'origin.html';
        });
        body.appendChild(actions);
        renderCollection(data, state);
    }

    function renderFate(data, state) {
        // Bad End：书的命运即变体绝笔，而非"藏之名山"
        if (state.badEnd) {
            return { title: state.badEnd.title || '绝笔', text: state.badEnd.lead || '' };
        }
        var submitted = state.finale && state.finale.fate === 'submitted';
        var deleted = state.finale && state.finale.deletion;

        if (!submitted) {
            return {
                title: '藏之名山',
                text: '呈上去的本子安然刊行，士林传抄。而原稿的副本，在你手里另誊了一册——'
                    + '你把它托给一位可信的山中僧寺，托给抄书人，托给时间。'
                    + '多年以后，若有人在残卷里读到那几段直笔，未必知道：那是一位门客在风声最紧的日子里，一笔一笔留下的。'
            };
        }

        // 刊行四档：根据压力值决定
        var tier = window.Book.getPublicationTier(state, data);
        return {
            title: (deleted ? '有阙呈上' : '全本行世') + tier.titleSuffix,
            text: tier.text
        };
    }

    window.Book.loadData().then(function (data) {
        var state = window.Book.readState();
        if (!state || !state.originDone) {
            window.location.href = 'origin.html';
            return;
        }
        if (!state.finale || !state.finale.fate) {
            window.location.href = 'journey.html';
            return;
        }
        renderEnding(data, state);
    }).catch(function (error) {
        console.error('结局数据加载失败：', error);
        body.innerHTML = '<div class="scene-card"><p class="scene-text">数据加载失败，请通过本地服务器访问。</p>'
            + '<button class="continue-button" id="btn-retry">重试</button></div>';
        document.getElementById('btn-retry').addEventListener('click', function () { window.location.reload(); });
    });
}());

// ── 导出书籍为PDF ──
async function exportBookAsPDF() {
    // 在用户手势内打开窗口，降低被弹窗拦截的概率
    var printWindow = window.open("", "_blank");
    if (!printWindow) {
        alert("请允许浏览器弹窗后再导出 PDF。");
        return;
    }

    setTimeout(async function () {
        // 加载真实数据
        var state = window.Book.readState();
        var data = await window.Book.loadData();

        if (!state || !data) {
            printWindow.document.write('<h1 style="font-family:sans-serif;padding:2em">数据加载失败，无法生成 PDF</h1>');
            printWindow.document.close();
            return;
        }

        var playerName = state.name || '门客';

        // 筛选记录：recorded（非 omit），blanks（omit）
        var parts = window.Book.partitionRecords(state);
        var recorded = parts.recorded;
        var blanks = parts.blanks;

        // 按 events.json 的 chapters 顺序构建章节数据
        var chaptersData = [];

        data.chapters.forEach(function (chapterInfo) {
            var chapterEvents = [];

            recorded.forEach(function (record) {
                var event = window.Book.eventById(data.events, record.eventId);
                if (event && event.chapter === chapterInfo.id) {
                    var choice = event.choices ? event.choices[record.choiceIndex] : null;
                    chapterEvents.push({
                        title: event.title,
                        place: event.place,
                        ancientText: event.source,
                        modernText: event.translation,
                        choiceText: choice ? choice.text : '无记录',
                        axes: choice ? choice.axes : { lijiao: 0, qingli: 0, kuangshen: 0 },
                        mode: record.mode,
                        gate: record.gate,
                        zhuan: choice ? choice.zhuan : '',
                        censored: !!event.censored
                    });
                }
            });

            if (chapterEvents.length > 0) {
                chaptersData.push({
                    title: chapterInfo.title,
                    intro: chapterInfo.intro,
                    events: chapterEvents
                });
            }
        });

        // 生成打印 HTML
        var printHTML = generatePrintHTML({
            playerName: playerName,
            recorded: recorded,
            blanks: blanks,
            chaptersData: chaptersData,
            state: state,
            data: data
        });

        printWindow.document.write(printHTML);
        printWindow.document.close();
        printWindow.focus();
        if (printWindow.document.fonts && printWindow.document.fonts.load) {
            printWindow.document.fonts.load('12pt "ChillSerif"').then(function () { printWindow.print(); }, function () { printWindow.print(); });
        } else {
            printWindow.print();
        }
    }, 300);
}

// 生成打印用 HTML 的核心函数
function generatePrintHTML(params) {
    var playerName = window.Book.escapeHTML(params.playerName);
    var recorded = params.recorded;
    var blanks = params.blanks;
    var chaptersData = params.chaptersData;
    var state = params.state;
    var data = params.data;
    // 打印窗口基于 about:blank，字体需用绝对路径才能加载
    var fontUrl = new URL('assets/fonts/ChillJinshuSongRegular.subset.woff2', window.location.href).href;

    var today = new Date().toLocaleDateString("zh-CN");
    var totalRecorded = recorded.length;
    var totalBlanks = blanks.length;

    var initialAxesPdf = state.initialAxes || { lijiao: 0, qingli: 0, kuangshen: 0 };
    var finalAxesPdf = state.axes || { lijiao: 0, qingli: 0, kuangshen: 0 };
    var evalTextPdf = window.Book.evaluateAxes(initialAxesPdf, finalAxesPdf);

    // 心境变迁页：初始与最终轴的图形化 HTML
    function pdfRenderAxisRow(axisId, axisName, leftLabel, rightLabel, val) {
        var pct = window.Book.axisPercent(val);
        return '<div class="pdf-axis-row">'
            + '<div class="pdf-axis-name">' + axisName + '</div>'
            + '<div class="pdf-axis-bar"><i style="left:' + pct + '%"></i></div>'
            + '<div class="pdf-axis-labels"><span>' + leftLabel + '</span><span>' + rightLabel + '</span></div>'
            + '</div>';
    }
    var pdfInitialAxisHtml = '';
    var pdfFinalAxisHtml = '';
    data.axes.forEach(function (axis) {
        pdfInitialAxisHtml += pdfRenderAxisRow(axis.id, axis.name, axis.left.label, axis.right.label, initialAxesPdf[axis.id] || 0);
        pdfFinalAxisHtml += pdfRenderAxisRow(axis.id, axis.name, axis.left.label, axis.right.label, finalAxesPdf[axis.id] || 0);
    });
    // 单事件页：该选择的轴向偏移图形化 HTML
    function pdfEventAxisHtml(axes) {
        var html = '';
        data.axes.forEach(function (axis) {
            var v = axes[axis.id] || 0;
            html += pdfRenderAxisRow(axis.id, axis.name, axis.left.label, axis.right.label, v);
        });
        return html;
    }

    // 统计各模式数量
    var modeCounts = {};
    recorded.forEach(function (r) { modeCounts[r.mode] = (modeCounts[r.mode] || 0) + 1; });

    // 门别统计与主要门别
    var gateCounts = window.Book.gateTally(state);
    var dominant = window.Book.dominantGate(state, data);
    var dominantGateId = dominant ? dominant.id : null;
    var dominantGateName = dominant ? dominant.name : '无';

    // 编者按文本（与网页结局页共用）
    var noteText = window.Book.buildEditorNote(state, data);

    // 构建章节 HTML
    var chaptersHTML = chaptersData.map(function (chapter) {
        var events = chapter.events || [];
        if (events.length === 0) return '';

        return `
        <div class="chapter">
            <h3>${chapter.title}</h3>
            <p class="chapter-intro">${chapter.intro}</p>
            ${events.map(function (event, idx) {
                var axes = event.axes || { lijiao: 0, qingli: 0, kuangshen: 0 };
                var mode = event.mode || 'record';
                var gateName = event.gate ? (data.gates.find(function (g) { return g.id === event.gate; }) || {}).name : '未分门';
                var censoredMark = event.censored ? ' <span class="censored-mark">【烫】</span>' : '';

                return `
                <div class="sub-section">
                    <h4>${event.title}${censoredMark}</h4>
                    <p class="event-place">${event.place}</p>

                    <h5>1. 故事文言文版</h5>
                    <p class="ancient-text">${event.ancientText}</p>

                    <h5>2. 故事现代文翻译版</h5>
                    <p class="modern-text">${event.modernText}</p>

                    <h5>3. 玩家选择与立场</h5>
                    <div class="choice">
                        <p><strong>记录模式：</strong>${window.Book.MODE_MARKS[mode] || mode} ${gateName ? '· 入《' + gateName + '》' : ''}</p>
                        <p>${event.choiceText}</p>
                    </div>
                    <div class="pdf-axis-group" style="margin:0.8em 0;">
                        ${pdfEventAxisHtml(axes)}
                    </div>

                    <h5>4. 编者按语</h5>
                    <p class="zhuan">${event.zhuan || '无'}</p>
                </div>
                `;
            }).join('')}
            <div class="divider"></div>
        </div>`;
    }).join('');

    // 目录生成
    var tocHTML = '';
    if (chaptersData.length > 0) {
        tocHTML = `
        <div style="text-align: left; margin: 2em auto; max-width: 90%;">
            <h2>目录</h2>
            <ol>
                <li>编者信息</li>
                <li>编者心境变迁</li>
                ${chaptersData.map(function (ch, i) {
                    return '<li>' + ch.title + ' <span class="toc-count">(' + ch.events.length + ' 则)</span></li>';
                }).join('')}
            </ol>
        </div>`;
    }

    // 模式统计字符串
    var modeStats = Object.entries(modeCounts).map(function (entry) {
        return (window.Book.MODE_MARKS[entry[0]] || entry[0]) + ' ' + entry[1] + '则';
    }).join('、') || '无';

    // Bad End 局：PDF 增加结局页
    var badEndHtml = '';
    if (state.badEnd) {
        badEndHtml = `
        <div class="chapter editor-note-page">
            <h2>风声尽头 · ${state.badEnd.title || '绝笔'}</h2>
            <p>${state.badEnd.lead || ''}</p>
            <p>${state.badEnd.text || ''}</p>
        </div>`;
    }

    return `
    <!DOCTYPE html>
    <html lang="zh-CN">
    <head>
        <meta charset="UTF-8">
        <title>世说新书 · ${playerName}编</title>
        <style>
            @font-face {
                font-family: 'ChillSerif';
                src: url('${fontUrl}') format('woff2');
                font-weight: normal;
                font-style: normal;
            }
            @page {
                size: A4;
                margin: 2cm;
                @bottom-center {
                    font-family: serif;
                    font-size: 9pt;
                    content: "世说新书 · ${playerName}编 · " counter(page);
                }
            }
            body {
                font-family: 'ChillSerif', serif;
                font-size: 12pt;
                line-height: 1.7;
                color: #2c2c2c;
                margin: 0;
                padding: 0 2cm;
                position: relative;
            }
            h1, h2, h3, h4, h5 {
                font-family: 'ChillSerif', serif;
                font-weight: 600;
                color: #1a1a2e;
                margin: 1.2em 0 0.6em 0;
                page-break-after: avoid;
            }
            h1 { font-size: 26pt; }
            h2 { font-size: 18pt; color: #3a3a5c; }
            h3 { font-size: 14pt; color: #2c3e50; border-bottom: 2px solid #3a3a5c; padding-bottom: 0.3em; }
            h4 { font-size: 12.5pt; color: #2c3e50; margin: 1.5em 0 0.5em 0; }
            h5 { font-size: 11.5pt; color: #4a4a6a; margin: 1em 0 0.4em 0; font-weight: 500; }
            p { margin: 0 0 0.6em 0; text-indent: 2em; text-align: justify; }
            .title-page { text-align: center; margin: 5em 0 3em 0; page-break-after: always; }
            .title-page h1 { font-size: 30pt; margin-bottom: 0.4em; letter-spacing: 0.1em; }
            .title-page h2 { font-size: 16pt; margin-bottom: 1.5em; color: #555; font-weight: 400; }
            .meta { font-size: 11pt; color: #777; margin: 1.5em 0; }
            .chapter-intro { font-size: 11pt; color: #555; margin: 0.5em 0 1.5em 0; text-indent: 2em; font-style: italic; }
            .event-place { font-size: 10pt; color: #888; margin: 0 0 0.8em 0; text-indent: 0; font-style: italic; }
            .ancient-text { font-size: 11.5pt; margin: 0.8em 0; text-indent: 2em; color: #2a2a2a; line-height: 1.8; }
            .modern-text { font-size: 11pt; margin: 0.8em 0; color: #3a3a3a; line-height: 1.7; }
            .choice { background: #fafafa; border-left: 3px solid #555; padding: 0.8em 1em; margin: 0.8em 0; font-size: 11pt; page-break-inside: avoid; }
            .choice p { margin: 0.3em 0; text-indent: 0; }
            .zhuan { font-size: 10.5pt; color: #444; margin: 0.5em 0; padding-left: 1em; border-left: 2px solid #ddd; font-style: italic; text-indent: 0; }
            .divider { width: 100%; height: 1px; background: #e0e0e0; margin: 2.5em 0; }
            .censored-mark { color: #c00; font-size: 0.85em; font-weight: bold; }
            .toc-count { color: #888; font-weight: 400; font-size: 0.9em; }
            .chapter { page-break-before: always; margin-bottom: 2em; }
            .chapter:first-of-type { page-break-before: auto; }
            .editor-note-page { page-break-before: always; margin-top: 2em; }
            .last-page { text-align: center; margin: 5em 0; font-size: 14pt; color: #666; letter-spacing: 0.2em; }
            .stat-item { margin: 0.3em 0; text-indent: 0; }
            /* PDF 坐标轴（黑白灰渐变，更细） */
            .pdf-axis-row { display: flex; flex-direction: column; gap: 0.35rem; margin-bottom: 0.8rem; font-size: 9.5pt; color: #333; }
            .pdf-axis-name { color: #333333; font-size: 10pt; font-weight: 600; letter-spacing: 0.06em; margin-bottom: 0.08rem; }
            .pdf-axis-bar { position: relative; height: 0.35rem; background: #cccccc; border: 1px solid #999999; border-radius: 0.2rem; }
            .pdf-axis-bar::before { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, #666666 0%, #dddddd 48%, #666666 100%); border-radius: 0.18rem; }
            .pdf-axis-bar i { position: absolute; top: 50%; left: 50%; width: 0.8rem; height: 0.8rem; border: 2px solid #555555; border-radius: 50%; background: #ffffff; box-shadow: 0 0 0 3px rgba(238, 238, 238, 0.9); transform: translate(-50%, -50%); }
            .pdf-axis-labels { display: flex; justify-content: space-between; color: #555555; font-size: 8pt; letter-spacing: 0.05em; margin-top: 0.12rem; }
            .pdf-axis-label { margin-top:0.6em; font-size:0.9em; color:#555; }
            .pdf-axis-group { margin: 0.5em 0 1.5em 0; }
            .player-name { font-family: serif; font-weight: 600; }
        </style>
    </head>
    <body>
        <!-- ==== 第一页：标题页 ==== -->
        <div class="title-page">
            <h1>世说新书 · <span class="player-name">${playerName}</span>编</h1>
            <h2>南朝刘义庆组织编纂</h2>
            <div class="meta">成书于 ${today}</div>
            ${tocHTML}
        </div>

        <!-- ==== Bad End 结局页 ==== -->
        ${badEndHtml}

        <!-- ==== 第二页：编者信息 + 编者按 ==== -->
        <div class="chapter editor-note-page">
            <h2>编者信息</h2>
            <div class="section">
                <p class="stat-item"><strong>编者姓名：</strong><span class="player-name">${playerName}</span></p>
                <p class="stat-item"><strong>编纂身份：</strong>南朝刘义庆门客</p>
                <p class="stat-item"><strong>成书时间：</strong>${today}</p>
                <p class="stat-item"><strong>书籍内容：</strong>九件魏晋轶事，记${totalRecorded}事${totalBlanks > 0 ? '，阙' + totalBlanks + '处' : '，无阙'}。</p>
                <p class="stat-item"><strong>主要门别：</strong>${dominantGateName}（${dominantGateId ? (gateCounts[dominantGateId] || 0) : 0}则）</p>
                <p class="stat-item"><strong>记录模式：</strong>${modeStats}</p>
                <p class="stat-item"><strong>编写背景：</strong>受命编撰魏晋轶事集，游历洛阳—山阳—会稽，依三条轴线（名教↔自然、情↔理、狂↔慎）取舍，记或不记，风声贯穿全程，决定书成之日命运。</p>
            </div>

            <h2>编者按</h2>
            <p>${noteText}</p>
        </div>

        <!-- ==== 心境变迁 ==== -->
        <div class="chapter editor-note-page">
            <h2>编者心境变迁</h2>
            <div class="section">
                <p class="stat-item"><strong>六试定底色时：</strong>名教←→自然 ${initialAxesPdf.lijiao >= 0 ? '+' : ''}${initialAxesPdf.lijiao}，情↔理 ${initialAxesPdf.qingli >= 0 ? '+' : ''}${initialAxesPdf.qingli}，狂↔慎 ${initialAxesPdf.kuangshen >= 0 ? '+' : ''}${initialAxesPdf.kuangshen}。</p>
                <div class="pdf-axis-label" style="margin-top:0.6em; font-size:0.9em; color:#555;">初始底色坐标</div>
                <div class="pdf-axis-group" style="margin:0.5em 0 1.5em 0;">${pdfInitialAxisHtml}</div>
                <p class="stat-item"><strong>九事编毕时：</strong>名教←→自然 ${finalAxesPdf.lijiao >= 0 ? '+' : ''}${finalAxesPdf.lijiao}，情↔理 ${finalAxesPdf.qingli >= 0 ? '+' : ''}${finalAxesPdf.qingli}，狂↔慎 ${finalAxesPdf.kuangshen >= 0 ? '+' : ''}${finalAxesPdf.kuangshen}。</p>
                <div class="pdf-axis-label" style="margin-top:0.6em; font-size:0.9em; color:#555;">最终底色坐标</div>
                <div class="pdf-axis-group" style="margin:0.5em 0 1.5em 0;">${pdfFinalAxisHtml}</div>
                <p class="stat-item">${evalTextPdf || '编书期间，你的性格底色保持了基本一致。'}</p>
            </div>
        </div>

        <!-- ==== 章节正文 ==== -->
        ${chaptersHTML}

        <!-- ==== 结尾 ==== -->
        <div class="last-page">
            ——全书完——
        </div>
    </body>
    </html>`;
}
