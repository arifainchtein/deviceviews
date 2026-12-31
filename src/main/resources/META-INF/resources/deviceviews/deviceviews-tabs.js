// deviceviews tabs (2026-11-08): custom data views, the same on the Teleonome (Annabelle's page) and on
// devices.digitalstables.com (the customer's page, e.g. /chilhuacle). A row of pills - the host's own views
// first (the map), then one pill per tab the farm made (e.g. "Greenhouse"), then "+ New tab". A tab is a name
// and the values it shows, picked from ALL of the farm's telepathons, plus the weather forecast. After the host's
// own views comes "Weather", always (2026-11-12): the forecast Annabelle downloaded, drawn by deviceviews-weather.js
// (load it before this file; without it there is no Weather pill and forecast items show "—"):
//
//   {type: "word", telepathon: "ChinampaData", dene: "Purpose", word: "Outdoor Temperature", label: "", charts: true}
//       charts: the 1h / 24h / 7d chart buttons under the value, as in a device's details (2026-11-08)
//   word and forecast items may have alerts: [{op: "<"|"<="|">"|">=", value: 5, color: "red"|"yellow"|"green"|"blue"}]:
//       the first that holds colours the tile's heading (e.g. tomorrow 06:00 < 5 -> blue, greenhouse > 35 -> red)
//   {type: "level", telepathon: "ChinampaData", tank: "Fish Tank", label: ""}      the level colour, as on the card
//   {type: "forecast", what: "temp"|"min"|"max", day: 0..4, hour: 0..23, label: ""}
//       from the "Weather Forecast" dene of Annabelle's telepathon (OpenWeather, the forecast the field devices
//       were sent), not downloaded here - until 2026-11-12 it came from Open-Meteo, another provider
//
// Values are found by telepathon name, dene name and dene word name, so a tab means the same on both hosts.
// Like the rest of deviceviews this only reads telepathons; the host keeps the tabs (save / remove below).
// Plain DOM, text set with textContent only; Bootstrap 3 classes (both hosts load it). Needs deviceviews-base.js
// and deviceviews-card.js (computeTelepathonAgeStatus) loaded first.
//
//   var tabs = DeviceViewsTabs.create({
//     pills: element, view: element, editor: element,   // where the pills, a tab and the tab editor go
//     telepathons: function() { return [...]; },          // the farm's telepathons now
//     builtIn: [{id: "map", name: "Map", available: fn, show: fn, hide: fn}],   // the host's own views; creator: true
//                                                         // draws one with "+ New tab" at the right (e.g. "+ Area");
//                                                         // settings: true draws it as a cog at the far right (its
//                                                         // name is the tooltip; e.g. the Analysis settings);
//                                                         // icon: an <svg> string to draw instead of the cog.
//                                                         // Clicking a settings pill that is showing closes it
//                                                         // (back to the pill shown before; tabs.closeSettings()
//                                                         // does the same). status: function() -> "green" |
//                                                         // "yellow" | "red" | "" colours an ordinary pill (e.g.
//                                                         // an area's care, 2026-12-18); statusTitle: its tooltip
//                                                         // area + values (2026-12-31): a view that can hold tabs:
//                                                         // area is its name, values() the element, inside the
//                                                         // host's own view, where their tiles go
//     tabs: [{id, name, items, area}],                    // the farm's tabs; one whose area is a builtIn's shows its
//                                                         // tiles there, with the same editor, and has no pill
//     canEdit: true,                                      // show "+ New tab" and "Edit"
//     needsCode: true,                                    // saving asks for the authenticator code (or a
//                                                         // function: false while the host knows it was just given)
//     save: function(tab, code) { return Promise({tabs, id}) },   // tab = {id (null: new), name, items}
//     remove: function(id, code) { return Promise({tabs}) },
//     ageSeconds: function(telepathonName) { return seconds or null },        // optional
//     canChart: function(telepathonName) { return true/false },               // optional: history to chart?
//     storageKey: "..."                                   // remembers the chosen pill in this browser
//   });
//   tabs.refresh();   // new telepathons: redraw the values
//   tabs.setTabs(t);  // the tabs changed elsewhere
//   DeviceViewsTabs.areaCare(c, "yyyy-MM-dd")   an area's care colour for a builtIn pill's status (2026-12-18), below
//   DeviceViewsTabs.schedule / scheduleDue / scheduleNext   the accepted irrigation schedule (2026-12-27), below
//   DeviceViewsTabs.rainDay(c, "yyyy-MM-dd")    the latest day whose rain counts as irrigation there (2026-12-20), or null
//
// Water networks (2026-11-20, deviceviews-waternetwork.js; load it before this file): a pill per network after the
// tabs, and "+ Water network" after "+ New tab". Pass
//     waterNetworks: [{id, name, chain}],              // chain: the stored "Water Network <name>" DeneChain
//     waterNetwork: {teleonomeName, chainPrefix, canCreate, needsCode,
//                    canEdit,                         // false: shown read-only (devices.digitalstables.com)
//                    note, sync,                      // passed to each network (deviceviews-waternetwork.js)
//                    save: function(chain, oldChainName, code) { return Promise },
//                    remove: function(chainName, code) { return Promise }}
//   tabs.setWaterNetworks(list);   // the stored networks changed (one being edited is kept as it is)

var DeviceViewsTabs = (function() {

	var DAYS = typeof DeviceViewsWeather !== 'undefined' ? DeviceViewsWeather.DAYS : ["today", "tomorrow", "the day after", "in 3 days", "in 4 days"];
	var WEATHER_PILL = 'weather';
	var WN_NEW = 'wn-new';
	function hasWaterNetworks() { return typeof DeviceViewsWaterNetwork !== 'undefined'; }
	var DROP_PATH = 'M12 2.5c-3.6 4.6-6.5 8.4-6.5 11.8a6.5 6.5 0 0 0 13 0C18.5 10.9 15.6 7.1 12 2.5z';
	function droplet() {
		var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', '13'); svg.setAttribute('height', '13');
		svg.setAttribute('aria-hidden', 'true'); svg.style.marginRight = '5px'; svg.style.verticalAlign = '-1px';
		var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
		p.setAttribute('d', DROP_PATH); p.setAttribute('fill', 'currentColor');
		svg.appendChild(p);
		return svg;
	}
	var LEVEL_HEX = {Red: '#e74c3c', Green: '#27ae60', Blue: '#2060ff', Gray: '#95a5a6'};
	// Soft bands for a tile's heading when one of its alerts holds; dark text, so they read in a dark theme too.
	var ALERT_COLORS = {
		red: {bg: '#fadbd8', fg: '#7b241c', name: 'Red'},
		yellow: {bg: '#fcf3cf', fg: '#7d6608', name: 'Yellow'},
		green: {bg: '#d5f5e3', fg: '#1d6b40', name: 'Green'},
		blue: {bg: '#d6eaf8', fg: '#1b4f72', name: 'Blue'}
	};
	var ALERT_OPS = {'<': 'below', '<=': 'at or below', '>': 'above', '>=': 'at or above'};
	var MAX_ALERTS = 4;

	// The first of the item's alerts that holds for this number, or null.
	function alertFor(item, number) {
		if (typeof number !== 'number' || isNaN(number)) return null;
		var alerts = item.alerts || [];
		for (var i = 0; i < alerts.length; i++) {
			var a = alerts[i], v = a.value;
			if (!ALERT_COLORS[a.color] || typeof v !== 'number') continue;
			if ((a.op === '<' && number < v) || (a.op === '<=' && number <= v) ||
				(a.op === '>' && number > v) || (a.op === '>=' && number >= v)) return a;
		}
		return null;
	}

	function toNumber(value) {
		if (typeof value === 'number') return value;
		if (typeof value === 'string' && /^\s*-?\d+(\.\d+)?\s*$/.test(value)) return parseFloat(value);
		return NaN;
	}

	// ---- styles, once: the Teleonome does not load deviceviews.css, so they come with the script ----
	function addStyles() {
		if (document.getElementById('dvt-styles')) return;
		var css =
			'.dvt-pills{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px;padding:0;list-style:none}' +
			'.dvt-pills .dvt-pill{font:inherit;font-size:14px;font-weight:600;border:1px solid var(--dvt-line,#d5dbd7);border-radius:999px;' +
			'  background:var(--dvt-card,#fff);color:var(--dvt-text,#1d2420);padding:6px 14px;cursor:pointer;line-height:1.3}' +
			'.dvt-pills .dvt-pill.dvt-on{background:var(--dvt-accent,#2f7d4f);border-color:var(--dvt-accent,#2f7d4f);color:var(--dvt-accent-text,#fff)}' +
			'.dvt-pills .dvt-pill.dvt-new{border-style:dashed;color:var(--dvt-muted,#5f6b64)}' +
			'.dvt-pills .dvt-pill.dvt-new.dvt-on{border-style:solid;color:var(--dvt-accent-text,#fff)}' +
			// 2026-12-03: the pills that make something (+ New tab, + Water network, a host's creator pills such as
			// + Area) sit together at the right, in the blue that matches the Digital Stables logo green (#39b54a)
			'.dvt-pills .dvt-gap{flex:1 1 auto}' +
			'.dvt-pills .dvt-pill.dvt-new{background:#3977b5;border:1px solid #3977b5;color:#fff}' +
			'.dvt-pills .dvt-pill.dvt-new.dvt-on{background:#2b5a89;border-color:#2b5a89;color:#fff}' +
			// a host's settings pills (builtIn settings: true): a round cog, last of all
			'.dvt-pills .dvt-pill.dvt-cog{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;padding:0;color:var(--dvt-muted,#5f6b64)}' +
			'.dvt-pills .dvt-pill.dvt-cog.dvt-on{color:var(--dvt-accent-text,#fff)}' +
			'.dvt-pills .dvt-pill.dvt-cog svg{width:20px;height:20px;display:block}' +
			// a builtIn pill's status (2026-12-18): tinted with a coloured edge; filled when it is showing
			'.dvt-pills .dvt-pill.dvt-st-green{background:#e3f5e8;border-color:#2f9e44;color:#1e5f2c}' +
			'.dvt-pills .dvt-pill.dvt-st-yellow{background:#fdf3cf;border-color:#e0a800;color:#5c4500}' +
			'.dvt-pills .dvt-pill.dvt-st-red{background:#fbe2d9;border-color:#d9480f;color:#8a2c06}' +
			'.dvt-pills .dvt-pill.dvt-st-green.dvt-on{background:#2f9e44;border-color:#2f9e44;color:#fff}' +
			'.dvt-pills .dvt-pill.dvt-st-yellow.dvt-on{background:#f0b400;border-color:#f0b400;color:#3b2f00}' +
			'.dvt-pills .dvt-pill.dvt-st-red.dvt-on{background:#d9480f;border-color:#d9480f;color:#fff}' +
			'.dvt-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 12px}' +
			'.dvt-head h2{margin:0;font-size:18px;font-weight:700}' +
			'.dvt-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(145px,1fr));gap:10px}' +
			'.dvt-tile{background:var(--dvt-tile,#f0f4f1);border-radius:10px;padding:10px 12px;min-width:0}' +
			'.dvt-tile .dvt-name{font-size:13px;font-weight:600;color:var(--dvt-text,#1d2420);overflow-wrap:anywhere}' +
			'.dvt-tile .dvt-from{font-size:12px;color:var(--dvt-muted,#5f6b64);overflow-wrap:anywhere}' +
			'.dvt-tile .dvt-value{font-size:26px;font-weight:700;line-height:1.25;margin-top:4px;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}' +
			'.dvt-tile .dvt-units{font-size:14px;font-weight:600;color:var(--dvt-muted,#5f6b64);margin-left:3px}' +
			'.dvt-tile .dvt-age{font-size:12px;color:var(--dvt-muted,#5f6b64);margin-top:2px}' +
			'.dvt-dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px;vertical-align:middle}' +
			'.dvt-square{display:inline-block;width:26px;height:26px;border-radius:4px;border:1px solid #999;vertical-align:middle;margin-right:8px}' +
			'.dvt-empty{color:var(--dvt-muted,#5f6b64);margin:4px 0}' +
			'.dvt-editor .dvt-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:8px 0;border-top:1px solid var(--dvt-line,#e3e7e4)}' +
			'.dvt-editor .dvt-row:first-child{border-top:0}' +
			'.dvt-editor .dvt-what{flex:1 1 220px;min-width:0;overflow-wrap:anywhere}' +
			'.dvt-editor .dvt-what small{display:block;color:var(--dvt-muted,#5f6b64)}' +
			'.dvt-editor .dvt-label{flex:0 1 180px;min-width:120px}' +
			'.dvt-editor .dvt-add{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:8px 0 4px}' +
			'.dvt-editor .dvt-add select{flex:1 1 200px;min-width:0;max-width:100%}' +
			'.dvt-editor .dvt-section{margin:14px 0 6px;font-weight:700}' +
			'.dvt-editor .dvt-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:14px}' +
			'.dvt-editor .dvt-code{width:10ch;text-align:center;letter-spacing:.2em}' +
			'.dvt-editor .dvt-message{color:#c0392b;min-height:1.2em;margin:8px 0 0}' +
			'.dvt-small-btn{padding:2px 9px}' +
			'.dvt-charts{margin-top:6px;display:flex;gap:4px;flex-wrap:wrap}' +
			'.dvt-tile .dvt-band{margin:-10px -12px 6px;padding:8px 12px 6px;border-radius:10px 10px 0 0}' +
			'.dvt-tile .dvt-band.dvt-alert .dvt-name,.dvt-tile .dvt-band.dvt-alert .dvt-from{color:inherit}' +
			'.dvt-tile .dvt-why{font-size:11px;font-weight:600;margin-top:2px}' +
			'.dvt-editor .dvt-alerts{flex:1 1 100%;display:flex;flex-direction:column;gap:4px;padding-left:12px}' +
			'.dvt-editor .dvt-alert-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:13px}' +
			'.dvt-editor .dvt-alert-row select,.dvt-editor .dvt-alert-row input{width:auto;display:inline-block}' +
			'.dvt-editor .dvt-alert-row input{width:7em}' +
			'.dvt-editor .dvt-swatch{display:inline-block;width:14px;height:14px;border-radius:3px;border:1px solid #999}' +
			'.dvt-link-btn{background:none;border:0;padding:0;color:var(--dvt-accent,#2f7d4f);font-weight:600;font-size:13px;cursor:pointer;align-self:flex-start}' +
			'.dvt-editor .dvt-chart-choice{display:inline-flex;align-items:center;gap:4px;margin:0 4px;font-weight:normal;font-size:13px;white-space:nowrap}';
		var style = document.createElement('style');
		style.id = 'dvt-styles';
		style.textContent = css;
		document.head.appendChild(style);
	}

	function el(tag, className, text) {
		var e = document.createElement(tag);
		if (className) e.className = className;
		if (text !== undefined && text !== null) e.textContent = text;
		return e;
	}

	function two(n) { return (n < 10 ? '0' : '') + n; }

	// ---- reading values out of the telepathons ----

	function telepathonNamed(list, name) {
		for (var i = 0; i < list.length; i++) if (list[i] && list[i]["Name"] === name) return list[i];
		return null;
	}

	function deneNamed(telepathon, name) {
		var denes = (telepathon && telepathon["Denes"]) || [];
		for (var i = 0; i < denes.length; i++) if (denes[i]["Name"] === name) return denes[i];
		return null;
	}

	function wordIn(dene, name) {
		var words = (dene && dene["DeneWords"]) || [];
		for (var i = 0; i < words.length; i++) if (words[i]["Name"] === name) return words[i];
		return null;
	}

	// The dene word, in the named dene; with no dene, the first dene that has it.
	function findWord(telepathon, deneName, wordName) {
		if (!telepathon) return null;
		if (deneName) return wordIn(deneNamed(telepathon, deneName), wordName);
		var denes = telepathon["Denes"] || [];
		for (var i = 0; i < denes.length; i++) {
			var w = wordIn(denes[i], wordName);
			if (w) return w;
		}
		return null;
	}

	function isShowable(value) {
		return value === null || ['string', 'number', 'boolean'].indexOf(typeof value) >= 0;
	}

	// A tank's level colour, as on the Teleonome's card (deviceviews-card.js levelColor): Sensors
	// "<tank> Height", "Minimum <tank> Level", "Maximum <tank> Level", Purpose "<tank> Measured Height".
	function levelOf(telepathon, tank) {
		var sensors = deneNamed(telepathon, "Sensors"), purpose = deneNamed(telepathon, "Purpose");
		var height = wordIn(sensors, tank + " Height"), min = wordIn(sensors, "Minimum " + tank + " Level"),
			max = wordIn(sensors, "Maximum " + tank + " Level"), measured = wordIn(purpose, tank + " Measured Height");
		if (!height || !min || !max || !measured) return {color: 'Gray', level: null};
		var lo = parseFloat(min["Value"]), hi = parseFloat(max["Value"]);
		var level = parseFloat(height["Value"]) - parseFloat(measured["Value"]);
		if (isNaN(lo) || isNaN(hi) || isNaN(level)) return {color: 'Gray', level: null};
		return {color: level < lo ? 'Red' : level > hi ? 'Blue' : 'Green', level: level, units: height["Units"] || ''};
	}

	// The tanks a telepathon can show a level colour for: each "Minimum <tank> Level" in its Sensors dene.
	function tanksOf(telepathon) {
		var tanks = [];
		var words = (deneNamed(telepathon, "Sensors") || {})["DeneWords"] || [];
		words.forEach(function(w) {
			var m = /^Minimum (.+) Level$/.exec(w["Name"] || '');
			if (m && wordIn(deneNamed(telepathon, "Purpose"), m[1] + " Measured Height")) tanks.push(m[1]);
		});
		return tanks;
	}

	function formatValue(value) {
		if (value === null || value === undefined || value === '') return '—';
		if (typeof value === 'boolean') return value ? 'Yes' : 'No';
		var n = typeof value === 'number' ? value : (/^-?\d+(\.\d+)?$/.test(String(value).trim()) ? parseFloat(value) : null);
		if (n === null) return String(value);
		if (Number.isInteger(n)) return n.toLocaleString();
		return n.toLocaleString(undefined, {maximumFractionDigits: Math.abs(n) < 10 ? 2 : 1});
	}

	// ---- the weather forecast: Annabelle's (deviceviews-weather.js) ----

	function hasWeather() { return typeof DeviceViewsWeather !== 'undefined'; }

	function forecastName(item) {
		if (item.what === 'min') return 'Minimum temperature ' + DAYS[item.day];
		if (item.what === 'max') return 'Maximum temperature ' + DAYS[item.day];
		return 'Temperature ' + DAYS[item.day] + ' at ' + two(item.hour) + ':00';
	}

	// What an item is, in words: {name, from}.
	function describe(item) {
		if (item.type === 'forecast') return {name: item.label || forecastName(item), from: 'Weather forecast'};
		if (item.type === 'level') return {name: item.label || item.tank + ' level', from: item.telepathon};
		return {name: item.label || item.word, from: item.telepathon + (item.dene ? ' › ' + item.dene : '')};
	}

	// ---- the pills, a tab, the editor ----

	function create(o) {
		addStyles();
		var tabs = o.tabs || [];
		var builtIn = o.builtIn || [];
		var active = null;
		var editing = null;   // the tab being made or changed: {id, name, items}
		var codeAsked = false;   // the host said no code was needed, but the save asked for one after all
		var networks = o.waterNetworks || [];
		var wno = o.waterNetwork || null;
		var wnInstances = {};   // pill id -> DeviceViewsWaterNetwork, kept so an edit survives the page refreshing
		var wnShowing = null;   // the pill id whose network is drawn in o.view now
		var wnNewName = null;
		function wnOn() { return hasWaterNetworks() && !!wno; }
		function networkById(id) {
			for (var i = 0; i < networks.length; i++) if (String(networks[i].id) === String(id)) return networks[i];
			return null;
		}
		function wnInstance(pillId) {
			if (wnInstances[pillId]) return wnInstances[pillId];
			var n = pillId === WN_NEW ? null : networkById(pillId.substring(3));
			if (pillId !== WN_NEW && !n) return null;
			wnInstances[pillId] = DeviceViewsWaterNetwork.create({
				view: o.view, teleonomeName: wno.teleonomeName, chain: n ? n.chain : null, name: n ? n.name : wnNewName,
				chainPrefix: wno.chainPrefix, telepathons: telepathons, canEdit: !!o.canEdit && wno.canEdit !== false, needsCode: wno.needsCode !== false,
				note: n && n.note ? n.note : wno.note, sync: wno.sync,
				save: function(chain, oldName, code) {
					return wno.save(chain, oldName, code).then(function(r) {
						// the network now lives under its chain's name: move the instance to that pill
						var id = chain.Name, inst = wnInstances[pillId];
						delete wnInstances[pillId];
						wnInstances['wn-' + id] = inst;
						networks = networks.filter(function(x) { return x.id !== id && (oldName === null || x.id !== oldName); })
							.concat([{id: id, name: inst.name(), chain: chain}]);
						active = 'wn-' + id; wnShowing = active; remember(); drawPills();
						return r;
					});
				},
				remove: function(chainName, code) { return wno.remove(chainName, code); },
				removed: function() {
					delete wnInstances[pillId];
					if (pillId !== WN_NEW) networks = networks.filter(function(x) { return 'wn-' + x.id !== pillId; });
					active = null; wnShowing = null; remember(); draw();
				}
			});
			return wnInstances[pillId];
		}

		try { active = localStorage.getItem(o.storageKey) || null; } catch (e) {}

		function telepathons() { return (o.telepathons() || []).filter(Boolean); }

		function remember() {
			try { localStorage.setItem(o.storageKey, active); } catch (e) {}
		}

		function tabById(id) {
			for (var i = 0; i < tabs.length; i++) if (String(tabs[i].id) === String(id)) return tabs[i];
			return null;
		}

		// the pill shown before a settings pill was opened, to go back to when it is closed
		var beforeSettings = null;
		function isSettings(id) { return builtIn.some(function(b) { return b.settings && b.id === id; }); }
		function closeSettings() {
			if (!isSettings(active)) return;
			active = beforeSettings && !isSettings(beforeSettings) ? beforeSettings : null;   // null: settle() takes the first
			remember(); draw();
		}

		// Tabs shown in an area (2026-12-31, Ari: the Greenhouse tab's values belong in the Greenhouse area). A tab whose
		// area is not there (renamed, deleted) keeps its own pill, so it is never lost.
		function areaViews() { return availableBuiltIns().filter(function(b) { return b.area && b.values; }); }
		function areaViewOf(tab) { return tab && tab.area ? areaViews().filter(function(b) { return b.area === tab.area; })[0] || null : null; }
		function pillTabs() { return tabs.filter(function(t) { return !areaViewOf(t); }); }
		function drawAreaValues(view) {
			var holder = view.values();
			if (!holder) return;
			var mine = tabs.filter(function(t) { return areaViewOf(t) === view; });
			mine.forEach(function(t) {
				var box = el('div');
				box.style.marginBottom = '14px';
				drawTab(t, box);
				holder.appendChild(box);
			});
			if (!mine.length && o.canEdit) {
				var add = el('button', 'btn btn-default btn-sm', '+ Values from devices');
				add.type = 'button';
				add.style.marginBottom = '10px';
				add.addEventListener('click', function() { openEditor(null, view.area); });
				holder.appendChild(add);
			}
			holder.hidden = !holder.firstChild;   // read-only and no values: no empty box
		}

		function availableBuiltIns() {
			return builtIn.filter(function(b) { return !b.available || b.available(); });
		}

		// The pill to show: the one chosen before when it is still there, else the first.
		function settle() {
			var ids = availableBuiltIns().map(function(b) { return b.id; }).concat(hasWeather() ? [WEATHER_PILL] : [])
				.concat(pillTabs().map(function(t) { return 'tab-' + t.id; }))
				.concat(wnOn() ? networks.map(function(n) { return 'wn-' + n.id; }) : [])
				.concat(wnOn() && wnInstances[WN_NEW] ? [WN_NEW] : []);
			if (active === 'new' && o.canEdit) return;
			if (ids.indexOf(active) < 0) active = ids.length ? ids[0] : null;
		}

		var COG_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
			'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09' +
			'A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09' +
			'A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09' +
			'a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';

		function drawPills() {
			o.pills.textContent = '';
			o.pills.classList.add('dvt-pills');
			var all = availableBuiltIns().filter(function(b) { return !b.creator && !b.settings; })
				.map(function(b) { return {id: b.id, name: b.name, status: b.status ? b.status() : '', statusTitle: b.statusTitle ? b.statusTitle() : ''}; })
				.concat(hasWeather() ? [{id: WEATHER_PILL, name: 'Weather'}] : [])
				.concat(pillTabs().map(function(t) { return {id: 'tab-' + t.id, name: t.name}; }))
				.concat(wnOn() ? networks.map(function(n) { return {id: 'wn-' + n.id, name: n.name, water: true}; }) : [])
				.concat(wnOn() && wnInstances[WN_NEW] ? [{id: WN_NEW, name: wnInstances[WN_NEW].name(), water: true}] : []);
			all.forEach(function(p) {
				var b = el('button', 'dvt-pill' + (p.status ? ' dvt-st-' + p.status : '') + (p.id === active && !editing ? ' dvt-on' : ''), p.name);
				if (p.statusTitle) b.title = p.statusTitle;
				if (p.water) b.insertBefore(droplet(), b.firstChild);
				b.type = 'button';
				b.setAttribute('aria-pressed', String(p.id === active && !editing));
				b.addEventListener('click', function() { editing = null; active = p.id; remember(); draw(); });
				o.pills.appendChild(b);
			});
			var makers = availableBuiltIns().filter(function(b) { return b.creator && !b.settings; });
			var cogs = availableBuiltIns().filter(function(b) { return b.settings; });
			if (o.canEdit || makers.length || cogs.length) o.pills.appendChild(el('span', 'dvt-gap'));
			if (o.canEdit) {
				var add = el('button', 'dvt-pill dvt-new' + (editing && editing.id == null ? ' dvt-on' : ''), '+ New tab');
				add.type = 'button';
				add.addEventListener('click', function() { openEditor(null); });
				o.pills.appendChild(add);
			}
			if (o.canEdit && wnOn() && wno.canEdit !== false && wno.canCreate !== false && !wnInstances[WN_NEW]) {
				var addw = el('button', 'dvt-pill dvt-new', '+ Water network');
				addw.type = 'button';
				addw.addEventListener('click', function() {
					var n = window.prompt('Name of the new water network (e.g. Farm water)', '');
					n = String(n || '').replace(/[:@#]/g, '').replace(/\s+/g, ' ').trim();
					if (!n) return;
					if (networks.some(function(x) { return x.name === n; })) { window.alert('There is already a water network called ' + n + '.'); return; }
					wnNewName = n; editing = null;
					delete wnInstances[WN_NEW];
					wnInstance(WN_NEW);   // made first: settle() keeps only pills that exist
					active = WN_NEW;
					draw();
				});
				o.pills.appendChild(addw);
			}
			makers.forEach(function(p) {   // builtIn {creator: true}: drawn with the + pills
				var b = el('button', 'dvt-pill dvt-new' + (p.id === active && !editing ? ' dvt-on' : ''), p.name);
				b.type = 'button';
				b.setAttribute('aria-pressed', String(p.id === active && !editing));
				b.addEventListener('click', function() { editing = null; active = p.id; remember(); draw(); });
				o.pills.appendChild(b);
			});
			cogs.forEach(function(p) {   // builtIn {settings: true}: a cog, last of all
				var on = p.id === active && !editing;
				var b = el('button', 'dvt-pill dvt-cog' + (on ? ' dvt-on' : ''));
				b.type = 'button';
				b.title = p.name;
				b.setAttribute('aria-label', p.name);
				b.setAttribute('aria-pressed', String(on));
				b.setAttribute('data-pill', p.id);
				b.innerHTML = p.icon || COG_SVG;
				b.addEventListener('click', function() {
					if (on) { closeSettings(); return; }   // showing: a second click closes it
					if (!isSettings(active)) beforeSettings = active;
					editing = null; active = p.id; remember(); draw();
				});
				o.pills.appendChild(b);
			});
			// nothing to choose between: no pills
			o.pills.hidden = all.length + makers.length + cogs.length + (o.canEdit ? 1 : 0) < 2 && !tabs.length;
		}

		function draw() {
			settle();
			drawPills();
			availableBuiltIns().forEach(function(b) { if (b.id !== active || editing) b.hide(); });
			builtIn.forEach(function(b) { if (b.available && !b.available()) b.hide(); });
			builtIn.forEach(function(b) {   // one element may serve every area
				var v = b.values ? b.values() : null;
				if (v) { v.textContent = ''; v.hidden = true; }
			});
			o.editor.hidden = !editing;
			var tab = !editing && active && active.indexOf('tab-') === 0 ? tabById(active.substring(4)) : null;
			var weather = !editing && active === WEATHER_PILL && hasWeather();
			var wn = !editing && wnOn() && active && active.indexOf('wn-') === 0 ? wnInstance(active) : null;
			o.view.hidden = !tab && !weather && !wn;
			if (!wn) wnShowing = null;
			if (editing) drawEditor();
			else if (wn) { if (wnShowing !== active) { wnShowing = active; wn.render(); } else wn.refresh(); }
			else if (weather) DeviceViewsWeather.render(o.view, telepathons());
			else if (tab) { o.view.textContent = ''; drawTab(tab, o.view); }
			else availableBuiltIns().forEach(function(b) { if (b.id === active) { b.show(); if (b.area && b.values) drawAreaValues(b); } });
		}

		// ---- one tab: a tile per value ----
		function drawTab(tab, view) {
			var list = telepathons();
			var head = el('div', 'dvt-head');
			head.appendChild(el('h2', null, tab.name));
			if (o.canEdit) {
				var edit = el('button', 'btn btn-default btn-sm', 'Edit');
				edit.type = 'button';
				edit.addEventListener('click', function() { openEditor(tab); });
				var buttons = el('div');
				if (!areaViewOf(tab) && areaViews().length && tab.items.length) {
					var copy = el('button', 'btn btn-default btn-sm', 'Copy to an area');
					copy.type = 'button';
					copy.title = 'Show the same values, names, charts and colours in an area; this tab stays';
					copy.style.marginRight = '8px';
					copy.addEventListener('click', function() { openCopy(tab); });
					buttons.appendChild(copy);
				}
				buttons.appendChild(edit);
				head.appendChild(buttons);
			}
			view.appendChild(head);
			if (!tab.items.length) {
				view.appendChild(el('p', 'dvt-empty', 'This tab shows nothing yet.' + (o.canEdit ? ' Press Edit to pick its values.' : '')));
				return;
			}
			var tiles = el('div', 'dvt-tiles');
			tab.items.forEach(function(item) { tiles.appendChild(tile(item, list)); });
			view.appendChild(tiles);
		}

		function tile(item, list) {
			var t = el('div', 'dvt-tile');
			var d = describe(item);
			var band = el('div', 'dvt-band');
			band.appendChild(el('div', 'dvt-name', d.name));
			band.appendChild(el('div', 'dvt-from', d.from));
			t.appendChild(band);
			// the heading in the colour of the first alert that holds, and why (not by colour alone)
			function alertOn(number, units) {
				var a = alertFor(item, number);
				if (!a) return;
				var c = ALERT_COLORS[a.color];
				band.classList.add('dvt-alert');
				band.style.background = c.bg;
				band.style.color = c.fg;
				band.appendChild(el('div', 'dvt-why', ALERT_OPS[a.op].charAt(0).toUpperCase() + ALERT_OPS[a.op].substring(1) + ' '
					+ formatValue(a.value) + (units ? ' ' + units : '')));
			}
			var value = el('div', 'dvt-value');
			t.appendChild(value);
			if (item.type === 'forecast') {
				var forecast = hasWeather() ? DeviceViewsWeather.find(list) : null;
				var f = forecast ? DeviceViewsWeather.value(forecast, item) : null;
				value.textContent = f ? formatValue(f.value) : '—';
				if (f) value.appendChild(el('span', 'dvt-units', f.units));
				if (f) alertOn(toNumber(f.value), f.units);
				if (!forecast) t.appendChild(el('div', 'dvt-age', 'No forecast from Annabelle yet'));
				else if (!f) t.appendChild(el('div', 'dvt-age', 'Not in the forecast (it covers 5 days, in 3-hour steps)'));
				else if (forecast.downloaded) t.appendChild(el('div', 'dvt-age', 'Downloaded ' + deviceViewsFormatAge(Math.max(0, Date.now() / 1000 - forecast.downloaded))));
				return t;
			}
			var telepathon = telepathonNamed(list, item.telepathon);
			if (!telepathon) {
				value.textContent = '—';
				t.appendChild(el('div', 'dvt-age', 'No data from ' + item.telepathon));
				return t;
			}
			if (item.type === 'level') {
				var lv = levelOf(telepathon, item.tank);
				var square = el('span', 'dvt-square');
				square.style.background = LEVEL_HEX[lv.color];
				if (lv.level !== null) square.title = formatValue(lv.level) + (lv.units ? ' ' + lv.units : '');
				value.appendChild(square);
				value.appendChild(document.createTextNode(lv.color === 'Gray' ? 'Unknown' : lv.color));
			} else {
				var w = findWord(telepathon, item.dene, item.word);
				value.textContent = w ? formatValue(w["Value"]) : '—';
				if (w && w["Units"]) value.appendChild(el('span', 'dvt-units', w["Units"]));
				if (w) alertOn(toNumber(w["Value"]), w["Units"]);
			}
			t.appendChild(age(telepathon));
			if (item.type === 'word' && item.charts && chartable(item.telepathon)) t.appendChild(chartButtons(item));
			return t;
		}

		function chartable(name) {
			return !o.canChart || o.canChart(name);
		}

		// The 1h / 24h / 7d buttons of a device's details (deviceviews-history.js answers their clicks, through
		// DeviceViewsHost.fetchHistory, so the chart popup is the same one).
		function chartButtons(item) {
			var holder = el('div', 'dvt-charts');
			[['1h', 3600000], ['24h', 86400000], ['7d', 604800000]].forEach(function(r) {
				var b = el('button', 'btn btn-xs btn-default telepathon-history-value', r[0]);
				b.type = 'button';
				b.setAttribute('data-telepathonname', item.telepathon);
				b.setAttribute('data-denename', item.dene || '');
				b.setAttribute('data-denewordname', item.word);
				b.setAttribute('data-range', String(r[1]));
				b.setAttribute('aria-label', r[0] + ' chart of ' + (item.label || item.word));
				holder.appendChild(b);
			});
			return holder;
		}

		// When the telepathon was last heard, coloured like its card.
		function age(telepathon) {
			var seconds = o.ageSeconds ? o.ageSeconds(telepathon["Name"]) : null;
			var color;
			if (seconds === null || seconds === undefined) {
				var s = computeTelepathonAgeStatus(telepathon);
				seconds = s.ageSeconds;
				color = s.statusColor;
			} else {
				color = seconds < 7200 ? '#27ae60' : seconds < 86400 ? '#f39c12' : '#e74c3c';
			}
			var a = el('div', 'dvt-age');
			var dot = el('span', 'dvt-dot');
			dot.style.background = color;
			a.appendChild(dot);
			a.appendChild(document.createTextNode(deviceViewsFormatAge(Math.max(0, seconds))));
			return a;
		}

		// ---- the editor: the tab's name and its values ----
		function openEditor(tab, area) {   // area: a new tab for that area
			editing = tab ? {id: tab.id, name: tab.name, items: JSON.parse(JSON.stringify(tab.items)), area: tab.area || ''}
				: {id: null, name: area ? areaDataName(area) : '', items: [], area: area || ''};
			draw();
			o.editor.scrollIntoView({behavior: 'smooth', block: 'start'});
		}

		// "Copy to an area" (2026-12-31): the editor with a copy of the tab, for the area its name begins with (GreenhouseDat:
		// Greenhouse), else the first; Save makes it, the tab stays as it is.
		function openCopy(tab) {
			var areas = areaViews().map(function(b) { return b.area; });
			var area = areas.filter(function(a) { return tab.name.toLowerCase().indexOf(a.toLowerCase()) === 0; })[0] || areas[0];
			editing = {id: null, name: areaDataName(area), items: JSON.parse(JSON.stringify(tab.items)), area: area, copyOf: tab.name};
			draw();
			o.editor.scrollIntoView({behavior: 'smooth', block: 'start'});
		}
		// "Greenhouse Data", or "Greenhouse Data 2".. when there is one: a tab's name is its place in the Denome
		function areaDataName(area) {
			var base = area + ' Data', name = base, n = 2;
			function taken(t) { return t.name.toLowerCase() === name.toLowerCase() || String(t.id).toLowerCase() === name.toLowerCase(); }
			while (tabs.some(taken)) name = base + ' ' + (n++);
			return name;
		}

		function drawEditor() {
			var list = telepathons();
			var e = o.editor;
			e.textContent = '';
			e.classList.add('dvt-editor');
			e.appendChild(el('h2', null, editing.copyOf ? 'Copy “' + editing.copyOf + '” to an area' : editing.id == null ? 'New tab' : 'Change “' + editing.name + '”'));

			var nameLabel = el('label', null, 'Name');
			nameLabel.setAttribute('for', 'dvt-name');
			e.appendChild(nameLabel);
			var name = el('input', 'form-control');
			name.id = 'dvt-name';
			name.maxLength = 40;
			name.placeholder = 'e.g. Greenhouse';
			name.value = editing.name;
			name.addEventListener('input', function() { editing.name = name.value; });
			e.appendChild(name);

			var areas = areaViews().map(function(b) { return b.area; });
			if (areas.length) {
				var whereLabel = el('label', null, 'Show it');
				whereLabel.setAttribute('for', 'dvt-area');
				whereLabel.style.marginTop = '10px';
				e.appendChild(whereLabel);
				var where = el('select', 'form-control');
				where.id = 'dvt-area';
				where.appendChild(new Option('As its own tab', ''));
				areas.forEach(function(a) { where.appendChild(new Option('In the area ' + a, a)); });
				if (editing.area && areas.indexOf(editing.area) < 0) where.appendChild(new Option('In the area ' + editing.area + ' (not there now)', editing.area));
				where.value = editing.area || '';
				where.addEventListener('change', function() {
					// a name made from the area follows it; one typed by hand stays
					if (editing.id == null && editing.area && where.value && editing.name === areaDataName(editing.area)) name.value = editing.name = areaDataName(where.value);
					editing.area = where.value;
				});
				e.appendChild(where);
			}

			e.appendChild(el('div', 'dvt-section', 'Values'));
			var rows = el('div');
			e.appendChild(rows);
			function drawRows() {
				rows.textContent = '';
				if (!editing.items.length) rows.appendChild(el('p', 'dvt-empty', 'None yet: add them below, from any device or the forecast.'));
				editing.items.forEach(function(item, i) {
					var row = el('div', 'dvt-row');
					var what = el('div', 'dvt-what');
					var plain = JSON.parse(JSON.stringify(item));
					plain.label = '';
					var d = describe(plain);
					what.appendChild(document.createTextNode(d.name));
					what.appendChild(el('small', null, d.from));
					row.appendChild(what);
					var label = el('input', 'form-control input-sm dvt-label');
					label.maxLength = 80;
					label.placeholder = 'Its own name (optional)';
					label.value = item.label || '';
					label.setAttribute('aria-label', 'Name shown for ' + d.name);
					label.addEventListener('input', function() { item.label = label.value; });
					row.appendChild(label);
					if (item.type === 'word' && chartable(item.telepathon)) {
						var choice = el('label', 'dvt-chart-choice');
						var box = el('input');
						box.type = 'checkbox';
						box.checked = !!item.charts;
						box.addEventListener('change', function() { item.charts = box.checked; });
						choice.appendChild(box);
						choice.appendChild(document.createTextNode('1h 24h 7d'));
						choice.title = 'Show the chart buttons under the value';
						row.appendChild(choice);
					}
					[['↑', 'Move up', -1], ['↓', 'Move down', 1]].forEach(function(m) {
						var b = el('button', 'btn btn-default btn-sm dvt-small-btn', m[0]);
						b.type = 'button';
						b.title = m[1];
						b.setAttribute('aria-label', m[1]);
						b.disabled = i + m[2] < 0 || i + m[2] >= editing.items.length;
						b.addEventListener('click', function() {
							var other = editing.items[i + m[2]];
							editing.items[i + m[2]] = item;
							editing.items[i] = other;
							drawRows();
						});
						row.appendChild(b);
					});
					var remove = el('button', 'btn btn-default btn-sm dvt-small-btn', '✕');
					remove.type = 'button';
					remove.title = 'Remove';
					remove.setAttribute('aria-label', 'Remove ' + d.name);
					remove.addEventListener('click', function() { editing.items.splice(i, 1); drawRows(); });
					row.appendChild(remove);
					if (item.type === 'word' || item.type === 'forecast') row.appendChild(alertRules(item));
					rows.appendChild(row);
				});
			}
			drawRows();

			// The value's colour rules, under it: "when below 5, Blue", first that holds wins.
			function alertRules(item) {
				var holder = el('div', 'dvt-alerts');
				function drawAlerts() {
					holder.textContent = '';
					(item.alerts || []).forEach(function(a, i) {
						var r = el('div', 'dvt-alert-row');
						r.appendChild(document.createTextNode(i === 0 ? 'Colour the heading when' : 'else when'));
						var op = el('select', 'form-control input-sm');
						op.setAttribute('aria-label', 'Comparison');
						Object.keys(ALERT_OPS).forEach(function(k) { op.appendChild(new Option(k.replace('<=', '\u2264').replace('>=', '\u2265') + ' (' + ALERT_OPS[k] + ')', k)); });
						op.value = a.op;
						op.addEventListener('change', function() { a.op = op.value; });
						r.appendChild(op);
						var v = el('input', 'form-control input-sm');
						v.type = 'number';
						v.step = 'any';
						v.value = typeof a.value === 'number' ? String(a.value) : '';
						v.setAttribute('aria-label', 'Value');
						v.addEventListener('input', function() { a.value = v.value === '' ? null : parseFloat(v.value); });
						r.appendChild(v);
						var swatch = el('span', 'dvt-swatch');
						var color = el('select', 'form-control input-sm');
						color.setAttribute('aria-label', 'Colour');
						Object.keys(ALERT_COLORS).forEach(function(k) { color.appendChild(new Option(ALERT_COLORS[k].name, k)); });
						color.value = a.color;
						function paint() { swatch.style.background = ALERT_COLORS[color.value].bg; }
						color.addEventListener('change', function() { a.color = color.value; paint(); });
						paint();
						r.appendChild(color);
						r.appendChild(swatch);
						var x = el('button', 'btn btn-default btn-sm dvt-small-btn', '\u2715');
						x.type = 'button';
						x.setAttribute('aria-label', 'Remove this colour rule');
						x.addEventListener('click', function() { item.alerts.splice(i, 1); drawAlerts(); });
						r.appendChild(x);
						holder.appendChild(r);
					});
					if ((item.alerts || []).length < MAX_ALERTS) {
						var add = el('button', 'dvt-link-btn', '+ Colour rule');
						add.type = 'button';
						add.addEventListener('click', function() {
							item.alerts = item.alerts || [];
							item.alerts.push({op: '<', value: null, color: item.alerts.length ? 'red' : 'blue'});
							drawAlerts();
							var inputs = holder.querySelectorAll('input');
							if (inputs.length) inputs[inputs.length - 1].focus();
						});
						holder.appendChild(add);
					}
				}
				drawAlerts();
				return holder;
			}

			// Add: first where from (a telepathon, or the forecast), then which value.
			e.appendChild(el('div', 'dvt-section', 'Add a value'));
			var add = el('div', 'dvt-add');
			var from = el('select', 'form-control');
			from.setAttribute('aria-label', 'From');
			from.appendChild(new Option('From…', ''));
			list.map(function(t) { return t["Name"]; }).sort().forEach(function(n) { from.appendChild(new Option(n, 't:' + n)); });
			from.appendChild(new Option('Weather forecast', 'forecast'));
			add.appendChild(from);
			var pick = el('div', 'dvt-add');
			pick.style.flex = '1 1 100%';
			pick.style.margin = '0';
			add.appendChild(pick);
			e.appendChild(add);

			// What is chosen in the picker but not added yet (2026-11-08: Save adds it, so a value picked without
			// pressing Add is not lost - the first Greenhouse tab was saved empty that way).
			var pending = function() { return null; };

			from.addEventListener('change', function() {
				pick.textContent = '';
				pending = function() { return null; };
				if (!from.value) return;
				if (from.value === 'forecast') return pickForecast(pick);
				pickWord(pick, telepathonNamed(list, from.value.substring(2)));
			});

			// Added: into the list above, and the picker starts again.
			function addItem(item) {
				editing.items.push(item);
				drawRows();
				from.value = '';
				pick.textContent = '';
				pending = function() { return null; };
			}

			function pickWord(holder, telepathon) {
				if (!telepathon) return;
				var select = el('select', 'form-control');
				select.setAttribute('aria-label', 'Value');
				var options = [];
				select.appendChild(new Option('Pick a value\u2026', ''));
				var tanks = tanksOf(telepathon);
				if (tanks.length) {
					var g = el('optgroup');
					g.label = 'Level colours';
					tanks.forEach(function(tank) {
						options.push({type: 'level', telepathon: telepathon["Name"], tank: tank, label: ''});
						g.appendChild(new Option(tank + ' level colour', String(options.length - 1)));
					});
					select.appendChild(g);
				}
				var denes = (telepathon["Denes"] || []).slice().sort(function(a, b) {
					function rank(d) { return d["Name"] === "Purpose" ? 0 : d["Name"] === "Sensors" ? 1 : 2; }
					return rank(a) - rank(b);
				});
				denes.forEach(function(dene) {
					if (dene["Name"] === 'Weather Forecast') return;   // the forecast is picked under "Weather forecast"
					var words = (dene["DeneWords"] || []).filter(function(w) { return w["Name"] && isShowable(w["Value"]); });
					if (!words.length) return;
					var g = el('optgroup');
					g.label = dene["Name"];
					words.forEach(function(w) {
						options.push({type: 'word', telepathon: telepathon["Name"], dene: dene["Name"], word: w["Name"], label: '',
							charts: chartable(telepathon["Name"])});
						var now = formatValue(w["Value"]) + (w["Units"] ? ' ' + w["Units"] : '');
						g.appendChild(new Option(w["Name"] + '  (' + now + ')', String(options.length - 1)));
					});
					select.appendChild(g);
				});
				if (!options.length) {
					holder.appendChild(el('p', 'dvt-empty', telepathon["Name"] + ' has no values to show yet.'));
					return;
				}
				holder.appendChild(select);
				pending = function() {
					var chosen = select.value === '' ? null : options[parseInt(select.value, 10)];
					return chosen ? JSON.parse(JSON.stringify(chosen)) : null;
				};
				holder.appendChild(addButton(function() {
					var chosen = pending();
					if (chosen) addItem(chosen);
				}));
			}

			function pickForecast(holder) {
				var what = el('select', 'form-control');
				what.setAttribute('aria-label', 'Which forecast');
				what.appendChild(new Option('Temperature at a time', 'temp'));
				what.appendChild(new Option('Minimum temperature of the day', 'min'));
				what.appendChild(new Option('Maximum temperature of the day', 'max'));
				var day = el('select', 'form-control');
				day.setAttribute('aria-label', 'Day');
				DAYS.forEach(function(d, i) { day.appendChild(new Option(d.charAt(0).toUpperCase() + d.substring(1), String(i))); });
				day.value = '1';
				var hour = el('select', 'form-control');
				hour.setAttribute('aria-label', 'Time');
				for (var h = 0; h < 24; h++) hour.appendChild(new Option(two(h) + ':00', String(h)));
				hour.value = '6';
				what.addEventListener('change', function() { hour.hidden = what.value !== 'temp'; });
				holder.appendChild(what);
				holder.appendChild(day);
				holder.appendChild(hour);
				pending = function() {
					return {type: 'forecast', what: what.value, day: parseInt(day.value, 10), hour: parseInt(hour.value, 10), label: ''};
				};
				holder.appendChild(addButton(function() { addItem(pending()); }));
			}

			function addButton(onAdd) {
				var b = el('button', 'btn btn-default', 'Add');
				b.type = 'button';
				b.addEventListener('click', onAdd);
				return b;
			}

			// Save, Cancel, Remove; the code first where the host asks for it.
			var actions = el('div', 'dvt-actions');
			var code = null;
			var askCode = codeAsked || (typeof o.needsCode === 'function' ? o.needsCode() : !!o.needsCode);
			if (askCode) {
				code = el('input', 'form-control dvt-code');
				code.inputMode = 'numeric';
				code.maxLength = 6;
				code.placeholder = 'Code';
				code.autocomplete = 'off';
				code.setAttribute('aria-label', 'Code from your authenticator app');
				actions.appendChild(code);
			}
			var save = el('button', 'btn btn-primary', 'Save');
			save.type = 'button';
			actions.appendChild(save);
			var cancel = el('button', 'btn btn-default', 'Cancel');
			cancel.type = 'button';
			actions.appendChild(cancel);
			var remove = null;
			if (editing.id != null) {
				remove = el('button', 'btn btn-danger', 'Remove tab');
				remove.type = 'button';
				remove.style.marginLeft = 'auto';
				actions.appendChild(remove);
			}
			e.appendChild(actions);
			if (askCode) e.appendChild(el('p', 'help-block', 'Saving needs the current code from your authenticator app.'));
			var message = el('p', 'dvt-message');
			e.appendChild(message);

			function busy(on) {
				[save, cancel, remove].forEach(function(b) { if (b) b.disabled = on; });
			}

			// Saving failed without a code box (the minutes without the code ran out): show the box.
			function failed(err) {
				if (!code && o.needsCode) {
					codeAsked = true;
					drawEditor();
					o.editor.querySelector('.dvt-message').textContent = err.message;
					var box = o.editor.querySelector('.dvt-code');
					if (box) box.focus();
				} else {
					message.textContent = err.message;
				}
			}

			function done(r, id) {
				codeAsked = false;
				tabs = r.tabs || tabs;
				editing = null;
				var view = id == null ? null : areaViewOf(tabById(id));
				if (view) active = view.id;
				else if (id != null) active = 'tab-' + id;
				else if (active && active.indexOf('tab-') === 0) active = null;   // removed; in an area, the area stays
				remember();
				draw();
			}

			save.addEventListener('click', function() {
				message.textContent = '';
				var n = editing.name.trim();
				if (!n) { message.textContent = 'Give the tab a name.'; name.focus(); return; }
				var notAdded = pending();
				if (notAdded) addItem(notAdded);
				editing.items.forEach(function(item) {
					if (item.alerts) item.alerts = item.alerts.filter(function(a) { return typeof a.value === 'number' && !isNaN(a.value); });
				});
				busy(true);
				o.save({id: editing.id, name: n, items: editing.items, area: editing.area || ''}, code ? code.value.trim() : '').then(function(r) {
					done(r, r.id != null ? r.id : editing.id);
				}).catch(failed).then(function() { busy(false); });
			});
			cancel.addEventListener('click', function() { editing = null; draw(); });
			if (remove) remove.addEventListener('click', function() {
				message.textContent = '';
				if (!window.confirm('Remove the tab “' + editing.name + '”?')) return;
				busy(true);
				o.remove(editing.id, code ? code.value.trim() : '').then(function(r) {
					done(r, null);
				}).catch(failed).then(function() { busy(false); });
			});
		}

		draw();

		return {
			// new telepathons: redraw what is showing (not the editor, so nothing typed is lost)
			refresh: function() { if (!editing) draw(); else drawPills(); },
			setTabs: function(t) { tabs = t || []; if (!editing) draw(); },
			setWaterNetworks: function(list) {
				networks = list || [];
				networks.forEach(function(n) { var inst = wnInstances['wn-' + n.id]; if (inst) inst.setChain(n.chain); });
				Object.keys(wnInstances).forEach(function(id) {
					if (id !== WN_NEW && !networkById(id.substring(3)) && !wnInstances[id].isEditing()) { delete wnInstances[id]; if (wnShowing === id) wnShowing = null; }
				});
				if (wnShowing) { var inst = wnInstances[wnShowing]; if (inst && !inst.isEditing()) { wnShowing = null; } }
				if (!editing) draw(); else drawPills();
			},
			// the host's own views changed (e.g. the map was switched off)
			redraw: draw,
			// close the settings pill that is showing, back to the pill before it (2026-12-18)
			closeSettings: closeSettings
		};
	}

	// ---- an area's care colour (2026-12-18), as Annabelle's Field Records work it out (FieldSubjects.areaCare) ----
	// c: {irrigateEveryDays?, fertilizeEveryDays?, irrigateAtTemperature?, dayTemperature?: {date, max},
	//     lastIrrigated, lastFertilized: "yyyy-MM-dd" of the plant or bed that waited longest, null when one never had it,
	//     plants: how many, rainCounts?, rainAtLeastMm?, rain?: {"yyyy-MM-dd": mm}}; today: "yyyy-MM-dd" (the farm's day).
	// Rain (2026-12-20): in an area with rainCounts, a day with at least rainAtLeastMm of rain is an irrigation of all of it.
	// Every N days: up to N green, up to 2N yellow, more (or never) red. Irrigate at temperature: on a day whose forecast
	// reaches it, red until every plant and bed was irrigated that day. The worst wins.
	// Schedule (2026-12-27): c.schedule {last, days: {"yyyy-MM-dd": litres each}}, the irrigation schedule accepted on
	// Annabelle, up to its last day, takes the place of both irrigation rules: green while nothing waits, yellow on a
	// scheduled day until every plant and bed had it, red after that day.
	// -> {status: "green" | "yellow" | "red" | "", title: "Irrigated 4 days ago - every 3 · ..."} for a builtIn pill.
	var CARE_ORDER = ['', 'green', 'yellow', 'red'];
	function areaCare(c, today) {
		var out = {status: '', title: ''}, parts = [];
		if (!c || !(c.plants > 0)) return out;
		function worse(st) { if (CARE_ORDER.indexOf(st) > CARE_ORDER.indexOf(out.status)) out.status = st; }
		function daysSince(d) {
			if (!d) return null;
			var a = Date.UTC(+d.substr(0, 4), +d.substr(5, 2) - 1, +d.substr(8, 2)), b = Date.UTC(+today.substr(0, 4), +today.substr(5, 2) - 1, +today.substr(8, 2));
			return Math.max(0, Math.round((b - a) / 86400000));
		}
		function when(d) { return d === null ? 'never' : d === 0 ? 'today' : d === 1 ? '1 day ago' : d + ' days ago'; }
		var plan = schedule(c, today);
		if (plan) {
			var due = scheduleDue(plan, c.lastIrrigated, today), next = scheduleNext(plan, today);
			worse(!due ? 'green' : due < today ? 'red' : 'yellow');
			parts.push('Accepted schedule: ' + (due ? 'to irrigate, due ' + due : next ? 'next irrigation ' + next : 'no more irrigation up to ' + c.schedule.last));
		}
		var rain = rainDay(c, today), lastIrrigated = rain && (!c.lastIrrigated || rain > c.lastIrrigated) ? rain : c.lastIrrigated;
		[['Irrigated', 'irrigateEveryDays', 'lastIrrigated'], ['Fertilized', 'fertilizeEveryDays', 'lastFertilized']].forEach(function(k) {
			var every = c[k[1]];
			if (!(every > 0) || (plan && k[0] === 'Irrigated')) return;
			var last = k[0] === 'Irrigated' ? lastIrrigated : c[k[2]];
			var d = daysSince(last);
			worse(d === null || d > 2 * every ? 'red' : d > every ? 'yellow' : 'green');
			parts.push(k[0] + ' ' + when(d) + (k[0] === 'Irrigated' && rain && last === rain && last !== c.lastIrrigated ? ' (rain, ' + c.rain[rain] + ' mm)' : '') + ' - every ' + every);
		});
		var hot = c.irrigateAtTemperature, day = c.dayTemperature;
		if (!plan && hot !== undefined && hot !== null && day && day.date === today && day.max >= hot) {
			var all = lastIrrigated === today;
			worse(all ? 'green' : 'red');
			parts.push('Hot day, ' + day.max + ' °C forecast: ' + (all ? 'all irrigated today' : 'not all irrigated today'));
		}
		out.title = parts.join(' · ');
		return out;
	}

	// The latest day, up to today, whose rain counts as irrigation in the area (FieldSubjects.lastRainDay), or null.
	function rainDay(c, today) {
		if (!c || !c.rainCounts || !c.rain) return null;
		var least = c.rainAtLeastMm > 0 ? c.rainAtLeastMm : 5, best = null;
		Object.keys(c.rain).forEach(function(d) { if (d <= today && c.rain[d] >= least && (best === null || d > best)) best = d; });
		return best;
	}

	// The accepted schedule's days while it is in force, {"yyyy-MM-dd": litres each} (empty: none to irrigate), or null.
	function schedule(c, today) { return c && c.schedule && c.schedule.days && c.schedule.last >= today ? c.schedule.days : null; }
	// The latest scheduled day up to today, unless last ("yyyy-MM-dd" or null, the last irrigation) is on it or since; or null.
	function scheduleDue(days, last, today) {
		var day = Object.keys(days).filter(function(d) { return d <= today; }).sort().pop() || null;
		return day && (!last || last < day) ? day : null;
	}
	// The next scheduled day after that one, or null.
	function scheduleNext(days, after) { return Object.keys(days).filter(function(d) { return d > after; }).sort()[0] || null; }

	return {create: create, forecastName: forecastName, areaCare: areaCare, rainDay: rainDay,
		schedule: schedule, scheduleDue: scheduleDue, scheduleNext: scheduleNext};
})();
