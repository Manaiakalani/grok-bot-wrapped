/* Slide models shared by the live story and the card/GIF/video painter.
   Copy lives once, on the slide object. */
(function () {
  "use strict";

  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var MONTH_LONG = {
    Jan: "January", Feb: "February", Mar: "March", Apr: "April", May: "May", Jun: "June",
    Jul: "July", Aug: "August", Sep: "September", Oct: "October", Nov: "November", Dec: "December"
  };
  var PALETTES = [
    ["#2b1055", "#7597de"], ["#3a0ca3", "#f72585"], ["#14213d", "#fca311"], ["#1a2980", "#26d0ce"],
    ["#41295a", "#2f0743"], ["#0b486b", "#f56217"], ["#4b1248", "#f0c27b"], ["#200122", "#6f0000"],
    ["#0f2027", "#2c5364"], ["#42275a", "#734b6d"], ["#141e30", "#243b55"], ["#232526", "#414345"],
    ["#1d2671", "#c33764"], ["#16222a", "#3a6073"], ["#360033", "#0b8793"]
  ];
  var BLOBS = [
    ["#ff5f6d", "#7c4dff", "#00e0c6"],
    ["#ffc857", "#ff3fa4", "#7c4dff"],
    ["#00e0c6", "#2c7bff", "#ff5f6d"]
  ];
  var DISP = '"Archivo Black", "Arial Black", sans-serif';
  var BODY = '"Albert Sans", system-ui, sans-serif';

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function fmt(n) { return Number(n || 0).toLocaleString("en-US"); }
  function dateLabel(iso) {
    if (!iso) return "";
    var p = iso.split("-");
    return MONTHS[(+p[1] || 1) - 1] + " " + (+p[2] || 1);
  }
  function dateLong(iso) {
    if (!iso) return "";
    var dt = new Date(iso + "T12:00:00");
    return dt.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  }
  function hourLabel(h) {
    var ap = h < 12 ? "AM" : "PM";
    var hh = h % 12 === 0 ? 12 : h % 12;
    return hh + " " + ap;
  }
  function possessive(name) {
    if (!name || name === "You" || name === "Your") return "Your";
    return /s$/i.test(name) ? name + "'" : name + "'s";
  }
  function words(text, grad) {
    return String(text).split(/\s+/).filter(Boolean).map(function (t) { return { t: t, grad: !!grad }; });
  }
  function plain(lines) {
    return lines.map(function (line) { return words(line, false); });
  }
  function trait() {
    var parts = Array.prototype.slice.call(arguments);
    return parts.map(function (p) { return typeof p === "string" ? { t: p } : p; });
  }
  function strong(t) { return { t: t, strong: true }; }

  function personality(d) {
    var t = d.totals || {};
    var b = d.busiest || {};
    var peak = b.peakHour || 0;
    var name, tag;
    if ((t.botsOnBox || 0) >= 25) {
      name = "The Fleet Admiral";
      tag = "A whole crew, and you know who to ask.";
    } else if (peak >= 22 || peak < 5) {
      name = "The Midnight Builder";
      tag = "The interesting work happens after dark.";
    } else if (peak < 9) {
      name = "The Early Shipper";
      tag = "You start before the day gets loud.";
    } else if ((t.longestStreakDays || 0) >= 30) {
      name = "The Streak Keeper";
      tag = "Showing up is the whole trick.";
    } else {
      name = "The Copilot";
      tag = "Steady hands, most weeks.";
    }
    var traits = [];
    if ((t.botsOnBox || 0) >= 8) {
      traits.push(trait("You kept ", strong(fmt(t.botsOnBox) + " bots"), " on the team, about " + t.avgBotsPerActiveDay + " of them on a typical active day."));
    }
    if ((t.longestStreakDays || 0) >= 7) {
      traits.push(trait("Your longest streak ran ", strong(t.longestStreakDays + " days"), ", " + dateLabel(t.longestStreakFrom) + " to " + dateLabel(t.longestStreakTo) + "."));
    }
    var top = (d.bots || [])[0];
    if (top && t.messages) {
      var share = Math.round(100 * top.messages / Math.max(1, t.messages));
      traits.push(trait(strong(top.name), " was home base, with " + share + "% of the messages."));
    }
    var phrase = (d.phrases || [])[0];
    if (phrase && phrase.count >= 5) {
      traits.push(trait("Your refrain was ", strong("“" + phrase.text + "”"), ", sent " + fmt(phrase.count) + " times."));
    }
    if ((t.lateNightUserMessages || 0) >= 20) {
      traits.push(trait(strong(fmt(t.lateNightUserMessages)), " of your messages landed between midnight and 5 AM."));
    }
    if ((t.weekendSharePct || 0) <= 25) {
      traits.push(trait("Weekends stayed mostly yours: ", strong(t.weekendSharePct + "%"), " of your messages fell on Saturday or Sunday."));
    }
    if (b.weekday) {
      traits.push(trait(strong(b.weekday + "s"), " were your busiest day, and you peaked around ", strong(hourLabel(peak)), "."));
    }
    return { name: name, tag: tag, traits: traits.slice(0, 5) };
  }

  function mediaLine(media) {
    if (!media) return "";
    var order = ["image", "video", "pdf", "document", "markdown", "archive", "table"];
    var labels = { image: "images", video: "videos", pdf: "PDFs", document: "documents", markdown: "notes", archive: "archives", table: "tables" };
    return order.filter(function (key) { return media[key] > 0; }).slice(0, 3)
      .map(function (key) { return fmt(media[key]) + " " + labels[key]; })
      .join(", ");
  }

  function partsText(parts) {
    return (parts || []).map(function (p) { return p.t; }).join("");
  }
  function partsHTML(parts) {
    return (parts || []).map(function (p) {
      return p.strong ? "<b>" + esc(p.t) + "</b>" : esc(p.t);
    }).join("");
  }

  function titleHTML(lines, tag) {
    return "<" + tag + ' data-anim="title">' + lines.map(function (line) {
      return '<span class="line">' + line.map(function (word) {
        return '<span class="w' + (word.grad ? " grad" : "") + '">' + esc(word.t) + "</span>";
      }).join(" ") + "</span>";
    }).join("") + "</" + tag + ">";
  }

  function barsHTML(items, extraClass, highlight) {
    var max = 1;
    items.forEach(function (item) { if (item.value > max) max = item.value; });
    var compact = items.length > 8;
    var label = items.map(function (item) { return item.label + " " + fmt(item.value); }).join(", ");
    return '<div class="chart ' + extraClass + (compact ? " compact" : "") + '" data-anim="body" role="img" aria-label="' + esc(label) + '">' +
      items.map(function (item) {
        var h = Math.max(4, Math.round(82 * item.value / max));
        var hl = highlight && item.label === highlight ? " hl" : "";
        return '<div class="bar' + hl + '">' +
          (compact ? "" : "<b>" + (item.value ? fmt(item.value) : "") + "</b>") +
          '<i style="--h:' + h + '%"></i><span>' + esc(item.label) + "</span></div>";
      }).join("") + "</div>";
  }

  function renderHTML(slide) {
    var html = [];
    if (slide.kicker) html.push('<p class="kicker" data-anim="kicker">' + esc(slide.kicker) + "</p>");
    if (slide.title) html.push(titleHTML(slide.title, slide.level || "h2"));
    if (slide.persona)       html.push('<h2 class="persona" data-anim="title">' + words(slide.persona).map(function (word) {
      return '<span class="w grad">' + esc(word.t) + "</span>";
    }).join(" ") + "</h2>");
    if (slide.heroCount != null) {
      html.push('<div class="hero' + (slide.heroSmall ? " small" : "") + '" data-anim="hero" data-count="' + Number(slide.heroCount) + '">0</div>');
    }
    if (slide.lead) html.push('<p class="lead" data-anim="lead">' + esc(slide.lead) + "</p>");
    if (slide.note) html.push('<p class="sub" data-anim="lead">' + esc(slide.note) + "</p>");
    if (slide.podium && slide.podium.length >= 3) {
      var order = [slide.podium[1], slide.podium[0], slide.podium[2]];
      var heights = [110, 150, 84];
      html.push('<div class="podium" data-anim="body">' + order.map(function (bot, i) {
        var rank = i === 1 ? 1 : i === 0 ? 2 : 3;
        return '<div class="pod p' + rank + '"><div class="nm">' + esc(bot.name) + '</div><div class="ct">' + fmt(bot.messages) + ' msgs</div><div class="col" style="height:' + heights[i] + 'px">' + rank + "</div></div>";
      }).join("") + "</div>");
    }
    if (slide.ranks && slide.ranks.length) {
      var rankList = slide.podium ? slide.ranks.slice(slide.podium.length) : slide.ranks;
      var max = slide.ranks[0].value || 1;
      if (rankList.length) html.push('<div class="rank" data-anim="body">' + rankList.map(function (item, i) {
        var w = Math.max(6, Math.round(100 * item.value / max));
        return '<div class="rrow' + (i === 0 && !slide.podium ? " top" : "") + '"><div class="n">' + (i + 1 + (slide.podium ? slide.podium.length : 0)) + '</div><div class="name">' + esc(item.name) +
          '<div class="track"><i class="fill" style="--w:' + w + '%"></i></div></div><div class="val">' + fmt(item.value) + "</div></div>";
      }).join("") + "</div>");
    }
    if (slide.bars) html.push(barsHTML(slide.bars, "primary", slide.barHighlight));
    if (slide.barsCaption) html.push('<p class="sub" data-anim="body">' + esc(slide.barsCaption) + "</p>");
    if (slide.bars2) html.push(barsHTML(slide.bars2, "secondary", slide.bar2Highlight));
    if (slide.clock) {
      html.push('<div class="clock" data-anim="body"><canvas class="clockcv" width="520" height="520" role="img" aria-label="' + esc(slide.clockLabel || "Messages around the clock") + '"></canvas></div>');
    }
    if (slide.cards) {
      html.push('<div class="cards" data-anim="body">' + slide.cards.map(function (card) {
        return '<div class="card"><div class="v">' + esc(card[0]) + '</div><div class="l">' + esc(card[1]) + "</div></div>";
      }).join("") + "</div>");
    }
    if (slide.rows) {
      html.push('<div class="plist" data-anim="body">' + slide.rows.map(function (row) {
        return '<div class="prow"><div class="st grad">' + esc(row.stat || "") + '</div><div><div class="pn">' + esc(row.name) + '</div><div class="pd">' + esc(row.detail || "") + "</div></div></div>";
      }).join("") + "</div>");
    }
    if (slide.wins) {
      html.push('<div class="wins" data-anim="body">' + slide.wins.map(function (win) {
        return '<div class="win"><div class="v grad">' + esc(win.value) + '</div><div><div class="l">' + esc(win.label) + '</div><div class="d">' + esc(win.detail || "") + "</div></div></div>";
      }).join("") + "</div>");
    }
    if (slide.chips && slide.chips.length) {
      html.push('<div class="chips" data-anim="body">' + slide.chips.map(function (chip) {
        return '<span class="chip">' + esc(chip) + "</span>";
      }).join("") + "</div>");
    }
    if (slide.traits) {
      html.push('<div class="traits" data-anim="body">' + slide.traits.map(function (parts) {
        return '<div class="trait"><i></i><span>' + partsHTML(parts) + "</span></div>";
      }).join("") + "</div>");
    }
    if (slide.hint) html.push('<p class="sub hint" data-anim="body">' + esc(slide.hint) + "</p>");
    if (slide.soundCta) html.push('<button type="button" class="sound-cta" data-anim="body">Tap for sound</button>');
    if (slide.foot) html.push('<p class="foot" data-anim="body">' + esc(slide.foot) + "</p>");
    return html.join("");
  }

  function build(data) {
    var t = data.totals;
    var b = data.busiest;
    var cov = data.coverage || {};
    var who = (data.owner && data.owner.name) || "You";
    var g = data.github || {};
    var persona = personality(data);
    var slides = [];
    function add(slide) {
      slide.html = renderHTML(slide);
      slides.push(slide);
    }

    add({
      id: "intro",
      level: "h1",
      kicker: cov.from ? dateLabel(cov.from) + " – " + dateLabel(cov.to) + ", " + data.year : String(data.year),
      title: [words(possessive(who)), words("Grok", true).concat(words("Bot", true)), words("Wrapped")],
      lead: "A year of bots, builds and wins, told in numbers.",
      hint: "Tap the right side to begin →",
      soundCta: true
    });

    add({
      id: "crew",
      kicker: "Your crew",
      heroCount: t.botsOnBox,
      lead: "bots on your team this year",
      bars: (data.newBotsByMonth || []).map(function (m) { return { label: m.month, value: m.count }; }),
      barsCaption: fmt(t.botsWithHistory) + " of them have chat history. Bars show new teammates by month."
    });

    var top = (data.bots || []).slice(0, 5);
    if (top.length >= 3) {
      add({
        id: "topbots",
        kicker: "Top bots",
        title: plain(["Your most-used", "teammates"]),
        podium: top.slice(0, 3),
        ranks: top.map(function (bot) { return { name: bot.name, value: bot.messages }; }),
        note: "Ranked by messages, yours and theirs."
      });
    }

    var attached = mediaLine(t.media);
    add({
      id: "messages",
      kicker: "The conversation",
      heroCount: t.messages,
      lead: "messages went back and forth",
      cards: [
        [fmt(t.userMessages), "messages from you"],
        [fmt(t.botMessages), "replies from your bots"],
        [fmt(t.userWords), "words you typed"],
        [fmt(t.userActiveDays), "days you checked in"]
      ],
      note: attached ? attached + " came along for the ride." : ""
    });

    if (t.longestStreakDays) {
      add({
        id: "streak",
        kicker: "Consistency",
        heroCount: t.longestStreakDays,
        lead: "days in a row with your bots",
        note: dateLabel(t.longestStreakFrom) + " to " + dateLabel(t.longestStreakTo) + (t.longestStreakTo === cov.to ? ", and still going." : "."),
        chips: [fmt(t.activeDays) + " active days", fmt(t.lateNightUserMessages) + " after midnight"].concat(
          ((data.routines || {}).confirmed || []).slice(0, 3).map(function (item) { return item.name; })
        )
      });
    }

    if (data.projects && data.projects.length) {
      add({
        id: "projects",
        kicker: "Top projects",
        title: plain(["What you built", "together"]),
        rows: data.projects.slice(0, 6).map(function (p) {
          return {
            stat: p.stat || "",
            name: p.name,
            detail: (p.statLabel ? p.statLabel + " · " : "") + (p.bots || []).slice(0, 3).join(", ")
          };
        })
      });
    }

    if (data.wins && data.wins.length) {
      add({
        id: "wins",
        kicker: "Biggest wins",
        title: plain(["Receipts from", "the year"]),
        wins: data.wins.slice(0, 5)
      });
    }

    if (g.authoredMerged) {
      add({
        id: "github",
        kicker: "On GitHub",
        heroCount: g.authoredMerged,
        heroSmall: true,
        lead: "pull requests you authored, merged in " + data.year,
        bars: (g.authoredMergedByMonth || []).map(function (m) { return { label: m.month, value: m.count }; }),
        chips: [
          g.dependabotMergedInOwnedRepos ? fmt(g.dependabotMergedInOwnedRepos) + " dependency updates merged" : "",
          g.topRepo ? "Top repo " + g.topRepo.name : ""
        ].filter(Boolean)
      });
    }

    add({
      id: "rhythm",
      kicker: "Your rhythm",
      title: plain([MONTH_LONG[b.monthByUserMessages] + " was your", "biggest month"]),
      bars: (data.months || []).map(function (m) { return { label: m.month, value: m.userMessages }; }),
      barHighlight: b.monthByUserMessages,
      barsCaption: "Your messages by weekday",
      bars2: (data.weekdays || []).map(function (w) { return { label: w.day, value: w.userMessages }; }),
      bar2Highlight: b.weekday
    });

    var busy = b.dayByUserMessages || {};
    add({
      id: "busiest",
      kicker: "Busiest day",
      title: plain([dateLong(busy.date)]),
      heroCount: busy.userMessages || 0,
      heroSmall: true,
      lead: "messages from you in one day",
      chips: busy.topBots || [],
      cards: [
        [hourLabel(b.peakHour), "your peak hour"],
        [fmt((b.mostBotsInOneDay || {}).bots || 0), "bots in one day (" + dateLabel((b.mostBotsInOneDay || {}).date) + ")"]
      ]
    });

    add({
      id: "clock",
      kicker: "Around the clock",
      title: plain(["When you show up"]),
      clock: data.hours || [],
      peakHour: b.peakHour,
      clockLabel: "Messages by hour, peaking at " + hourLabel(b.peakHour),
      cards: [
        [hourLabel(b.peakHour), "peak hour"],
        [fmt(t.lateNightUserMessages), "messages from midnight to 5 AM"]
      ]
    });

    if (data.phrases && data.phrases.length) {
      add({
        id: "phrases",
        kicker: "Your catchphrases",
        title: plain(["Short, and", "to the point"]),
        ranks: data.phrases.slice(0, 6).map(function (p) { return { name: "“" + p.text + "”", value: p.count }; }),
        note: "Your most repeated short messages. Nothing longer is kept."
      });
    }

    if (data.moments && data.moments.length) {
      add({
        id: "moments",
        kicker: "Memorable moments",
        title: plain(["Remember when"]),
        rows: data.moments.slice(0, 4).map(function (m) { return { stat: m.date || "", name: m.title, detail: m.text }; })
      });
    }

    add({
      id: "persona",
      kicker: "Your Grok Bot personality",
      persona: persona.name,
      lead: persona.tag,
      traits: persona.traits
    });

    var cells = [
      [fmt(t.botsOnBox), "bots on the team"],
      [fmt(t.messages), "messages exchanged"],
      [fmt(t.userMessages), "messages from you"],
      [fmt(t.longestStreakDays) + " days", "longest streak"],
      g.authoredMerged ? [fmt(g.authoredMerged), "PRs merged on GitHub"] : [fmt(t.userWords), "words typed"],
      g.dependabotMergedInOwnedRepos ? [fmt(g.dependabotMergedInOwnedRepos), "dependency updates merged"] : [fmt(t.activeDays), "active days"]
    ];
    add({
      id: "summary",
      summary: true,
      kicker: who + "’s " + data.year + " · " + dateLabel(cov.from) + " – " + dateLabel(cov.to),
      title: plain(["Grok Bot Wrapped"]),
      persona: persona.name,
      cards: cells,
      chips: (data.bots || []).slice(0, 3).map(function (bot, i) { return "#" + (i + 1) + " " + bot.name; }),
      foot: cov.note || ""
    });

    return slides;
  }

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function wrap(ctx, text, maxW) {
    var words = String(text || "").split(/\s+/);
    var lines = [];
    var line = "";
    words.forEach(function (word) {
      if (!word) return;
      var next = line ? line + " " + word : word;
      if (ctx.measureText(next).width > maxW && line) {
        lines.push(line);
        line = word;
      } else line = next;
    });
    if (line) lines.push(line);
    return lines;
  }
  function fit(ctx, text, maxW, start, family) {
    var px = start;
    do {
      ctx.font = px + "px " + family;
      if (ctx.measureText(text).width <= maxW || px <= 22) break;
      px -= 2;
    } while (px > 22);
    return px;
  }
  function ease(p) { return 1 - Math.pow(1 - Math.max(0, Math.min(1, p)), 3); }
  function progress(time, enterMs) {
    if (!isFinite(time)) return 1;
    return ease(time / Math.max(0.2, enterMs / 1000));
  }

  function paint(ctx, w, h, time, slide, index, total, data) {
    var s = w / 1080;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.clearRect(0, 0, 1080, 1920);
    var palette = PALETTES[index % PALETTES.length];
    var blobs = BLOBS[index % BLOBS.length];
    var drift = isFinite(time) ? time : 1.4;
    var grd = ctx.createRadialGradient(220, 0, 40, 540, 900, 1500);
    grd.addColorStop(0, palette[1]);
    grd.addColorStop(0.55, palette[0]);
    grd.addColorStop(1, "#07061a");
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 1080, 1920);
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = 0.55;
    ctx.filter = "blur(70px)";
    [[blobs[0], 140 + Math.sin(drift) * 30, 180], [blobs[1], 980, 1760 + Math.cos(drift) * 20], [blobs[2], 620, 980]].forEach(function (blob, i) {
      ctx.fillStyle = blob[0];
      ctx.beginPath();
      ctx.ellipse(blob[1], blob[2], 380 - i * 40, 300 - i * 30, drift * 0.2, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
    ctx.filter = "none";
    ctx.fillStyle = "#ffc857";
    ctx.beginPath();
    ctx.arc(92, 108, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.82)";
    ctx.font = "800 28px " + BODY;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("GROK BOT WRAPPED " + data.year, 118, 118);
    ctx.textAlign = "right";
    ctx.fillText((index + 1) + " / " + total, 990, 118);
    ctx.textAlign = "left";

    var tl = window.WrappedMotion ? window.WrappedMotion.resolve(slide.id) : { enter: 800, confetti: false };
    var p = progress(time, tl.enter);
    ctx.save();
    ctx.globalAlpha = 0.2 + 0.8 * p;
    ctx.translate(0, (1 - p) * 42);

    var X = 88;
    var MAXW = 904;
    var y = 250;
    function kicker(text) {
      ctx.fillStyle = "rgba(255,255,255,.8)";
      ctx.font = "800 30px " + BODY;
      ctx.fillText(String(text || "").toUpperCase(), X, y);
      y += 64;
    }
    function paintWords(lines, startPx) {
      var px = startPx;
      lines.forEach(function (line) {
        px = Math.min(px, fit(ctx, line.map(function (w) { return w.t; }).join(" "), MAXW, px, DISP));
      });
      lines.forEach(function (line) {
        var x = X;
        ctx.font = px + "px " + DISP;
        line.forEach(function (word, wi) {
          var shown = word.t;
          if (word.grad) {
            var width = ctx.measureText(shown).width;
            var g = ctx.createLinearGradient(x, y, x + Math.max(40, width), y);
            g.addColorStop(0, "#ffc857");
            g.addColorStop(0.5, "#ff5f6d");
            g.addColorStop(1, "#ff3fa4");
            ctx.fillStyle = g;
          } else ctx.fillStyle = "#fff";
          ctx.fillText(shown, x, y + px * 0.82);
          x += ctx.measureText(shown).width + (wi < line.length - 1 ? ctx.measureText(" ").width : 0);
        });
        y += px * 1.02;
      });
      y += 18;
    }
    function hero(count) {
      var text = fmt(Math.round(count * (isFinite(time) ? p : 1)));
      var px = fit(ctx, text, MAXW, slide.heroSmall ? 220 : 300, DISP);
      var g = ctx.createLinearGradient(X, y, X, y + px);
      g.addColorStop(0, "#fff");
      g.addColorStop(1, "rgba(255,255,255,.72)");
      ctx.font = px + "px " + DISP;
      ctx.fillStyle = g;
      ctx.fillText(text, X, y + px * 0.8);
      y += px * 0.92 + 16;
    }
    function lead(text) {
      ctx.fillStyle = "#fff";
      ctx.font = "700 46px " + BODY;
      wrap(ctx, text, MAXW).forEach(function (line) {
        ctx.fillText(line, X, y + 36);
        y += 58;
      });
      y += 8;
    }
    function note(text) {
      if (!text) return;
      ctx.fillStyle = "rgba(255,255,255,.78)";
      ctx.font = "600 30px " + BODY;
      wrap(ctx, text, MAXW).slice(0, 3).forEach(function (line) {
        ctx.fillText(line, X, y + 28);
        y += 40;
      });
      y += 8;
    }
    if (slide.kicker) kicker(slide.kicker);
    if (slide.title) paintWords(slide.title, slide.level === "h1" ? 92 : 72);
    if (slide.persona) paintWords([words(slide.persona)], slide.summary ? 84 : 100);
    if (slide.heroCount != null) hero(slide.heroCount);
    if (slide.lead) lead(slide.lead);
    if (slide.note) note(slide.note);

    if (slide.cards) {
      var cw = (MAXW - 24) / 2;
      var ch = 200;
      slide.cards.forEach(function (card, k) {
        var x = X + (k % 2) * (cw + 24);
        var yy = y + Math.floor(k / 2) * (ch + 20);
        ctx.fillStyle = "rgba(255,255,255,.12)";
        rr(ctx, x, yy, cw, ch, 32);
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,.22)";
        ctx.lineWidth = 2;
        ctx.stroke();
        var px = fit(ctx, String(card[0]), cw - 56, 72, DISP);
        ctx.font = px + "px " + DISP;
        ctx.fillStyle = "#fff";
        ctx.fillText(String(card[0]), x + 28, yy + 100);
        ctx.font = "700 28px " + BODY;
        ctx.fillStyle = "rgba(255,255,255,.8)";
        wrap(ctx, card[1], cw - 56).slice(0, 2).forEach(function (line, li) {
          ctx.fillText(line, x + 28, yy + 148 + li * 34);
        });
      });
      y += Math.ceil(slide.cards.length / 2) * (ch + 20) + 10;
    }
    function paintBars(items, height) {
      if (!items || !items.length) return;
      var max = 1;
      items.forEach(function (item) { if (item.value > max) max = item.value; });
      var bw = MAXW / items.length;
      var base = y + height;
      items.forEach(function (item, k) {
        var bh = Math.max(8, (height - 70) * (item.value / max) * p);
        var x = X + k * bw + bw * 0.16;
        var barW = bw * 0.68;
        var g = ctx.createLinearGradient(0, base - bh, 0, base);
        g.addColorStop(0, "#00e0c6");
        g.addColorStop(1, "#7c4dff");
        ctx.fillStyle = g;
        rr(ctx, x, base - bh, barW, bh, 10);
        ctx.fill();
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(255,255,255,.8)";
        ctx.font = "700 24px " + BODY;
        ctx.fillText(item.label, x + barW / 2, base + 36);
        ctx.textAlign = "left";
      });
      y = base + 64;
    }
    if (slide.bars) { y += 16; paintBars(slide.bars, slide.bars2 ? 280 : 380); }
    if (slide.barsCaption) { y += 8; note(slide.barsCaption); }
    if (slide.bars2) paintBars(slide.bars2, 200);
    if (slide.ranks) {
      var maxR = slide.ranks[0].value || 1;
      slide.ranks.forEach(function (item, k) {
        var yy = y + k * 118;
        ctx.fillStyle = "#fff";
        ctx.font = "54px " + DISP;
        ctx.fillText(String(k + 1), X, yy + 48);
        ctx.font = "800 40px " + BODY;
        var name = item.name;
        while (name.length > 1 && ctx.measureText(name).width > 560) name = name.slice(0, -2) + "…";
        ctx.fillText(name, X + 78, yy + 46);
        ctx.fillStyle = "rgba(255,255,255,.16)";
        rr(ctx, X + 78, yy + 66, 620, 16, 8);
        ctx.fill();
        var g = ctx.createLinearGradient(X + 78, 0, X + 700, 0);
        if (k === 0) { g.addColorStop(0, "#ffc857"); g.addColorStop(1, "#ff3fa4"); }
        else { g.addColorStop(0, "#00e0c6"); g.addColorStop(1, "#7c4dff"); }
        ctx.fillStyle = g;
        rr(ctx, X + 78, yy + 66, Math.max(16, 620 * (item.value / maxR) * p), 16, 8);
        ctx.fill();
        ctx.textAlign = "right";
        ctx.fillStyle = "rgba(255,255,255,.82)";
        ctx.font = "800 34px " + BODY;
        ctx.fillText(fmt(item.value), X + MAXW, yy + 78);
        ctx.textAlign = "left";
      });
      y += slide.ranks.length * 118 + 10;
    }
    (slide.rows || []).forEach(function (row) {
      ctx.font = "600 28px " + BODY;
      var lines = wrap(ctx, row.detail || "", 620).slice(0, 2);
      var rh = Math.max(118, 86 + lines.length * 34);
      ctx.fillStyle = "rgba(255,255,255,.12)";
      rr(ctx, X, y, MAXW, rh, 28);
      ctx.fill();
      ctx.fillStyle = "#ffc857";
      var sp = fit(ctx, row.stat || "", 180, 48, DISP);
      ctx.font = sp + "px " + DISP;
      ctx.textAlign = "center";
      ctx.fillText(row.stat || "", X + 110, y + rh / 2 + sp * 0.3);
      ctx.textAlign = "left";
      ctx.fillStyle = "#fff";
      ctx.font = "800 36px " + BODY;
      ctx.fillText(row.name, X + 220, y + 52);
      ctx.fillStyle = "rgba(255,255,255,.78)";
      ctx.font = "600 26px " + BODY;
      lines.forEach(function (line, li) { ctx.fillText(line, X + 220, y + 90 + li * 32); });
      y += rh + 14;
    });
    (slide.wins || []).forEach(function (win) {
      var sp = fit(ctx, win.value, 300, 78, DISP);
      ctx.font = sp + "px " + DISP;
      ctx.fillStyle = "#ffc857";
      ctx.textAlign = "right";
      ctx.fillText(win.value, X + 310, y + 72);
      ctx.textAlign = "left";
      ctx.fillStyle = "#fff";
      ctx.font = "800 36px " + BODY;
      var ll = wrap(ctx, win.label, 540).slice(0, 2);
      ll.forEach(function (line, li) { ctx.fillText(line, X + 340, y + 48 + li * 42); });
      ctx.fillStyle = "rgba(255,255,255,.75)";
      ctx.font = "600 26px " + BODY;
      wrap(ctx, win.detail || "", 540).slice(0, 2).forEach(function (line, li) {
        ctx.fillText(line, X + 340, y + 52 + ll.length * 42 + li * 32);
      });
      y += 168;
    });
    if (slide.clock && slide.clock.length) {
      var cx = 540;
      var cy = y + 250;
      var R = 230;
      var maxC = 1;
      slide.clock.forEach(function (hour) { if (hour.userMessages > maxC) maxC = hour.userMessages; });
      slide.clock.forEach(function (hour) {
        var a0 = hour.hour / 24 * Math.PI * 2 - Math.PI / 2;
        var a1 = (hour.hour + 0.78) / 24 * Math.PI * 2 - Math.PI / 2;
        var r0 = R * 0.42;
        var r1 = r0 + R * 0.55 * (hour.userMessages / maxC) * p;
        ctx.beginPath();
        ctx.arc(cx, cy, r1, a0, a1);
        ctx.arc(cx, cy, r0, a1, a0, true);
        ctx.closePath();
        ctx.fillStyle = hour.hour === slide.peakHour ? "#ffc857" : "rgba(0,224,198,.9)";
        ctx.fill();
      });
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      ctx.font = "700 26px " + BODY;
      ctx.fillText("12 AM", cx, cy - R * 0.15);
      ctx.fillText("12 PM", cx, cy + R * 0.22);
      ctx.textAlign = "left";
      y = cy + R + 36;
    }
    if (slide.chips && slide.chips.length) {
      var cxp = X;
      ctx.font = "800 30px " + BODY;
      slide.chips.forEach(function (chip) {
        var tw = ctx.measureText(chip).width + 48;
        if (cxp + tw > X + MAXW) { cxp = X; y += 70; }
        ctx.fillStyle = "rgba(255,255,255,.14)";
        rr(ctx, cxp, y, tw, 58, 29);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.fillText(chip, cxp + 24, y + 38);
        cxp += tw + 12;
      });
      y += 78;
    }
    (slide.traits || []).forEach(function (parts) {
      ctx.fillStyle = "#ffc857";
      ctx.beginPath();
      ctx.arc(X + 10, y + 16, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = "600 34px " + BODY;
      wrap(ctx, partsText(parts), MAXW - 48).slice(0, 3).forEach(function (line) {
        ctx.fillText(line, X + 32, y + 28);
        y += 44;
      });
      y += 12;
    });
    ctx.restore();

    if (tl.confetti && isFinite(time) && time > 0.35) {
      var age = time - 0.35;
      var colors = ["#ffc857", "#ff5f6d", "#ff3fa4", "#00e0c6", "#7c4dff", "#fff"];
      for (var i = 0; i < 64; i++) {
        var seed = Math.sin(i * 12.9898) * 43758.5453;
        var frac = seed - Math.floor(seed);
        var x = 540 + (frac - 0.5) * 860;
        var vx = Math.sin(i * 2.1) * 260;
        var vy = -380 - (i % 6) * 36;
        var px = x + vx * age;
        var py = 640 + vy * age + 520 * age * age;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(age * 3 + i);
        ctx.fillStyle = colors[i % colors.length];
        ctx.globalAlpha = Math.max(0, 1 - age / 2.4);
        ctx.fillRect(-8, -3, 16, 6);
        ctx.restore();
      }
    }

    ctx.fillStyle = "rgba(255,255,255,.62)";
    ctx.font = "600 26px " + BODY;
    ctx.textAlign = "center";
    ctx.fillText((data.coverage && data.coverage.note) || slide.foot || "", 540, 1864);
    ctx.textAlign = "left";
  }

  window.WrappedCards = {
    build: build,
    paint: paint,
    personality: personality,
    palettes: PALETTES,
    blobs: BLOBS,
    fmt: fmt,
    hourLabel: hourLabel
  };
})();
