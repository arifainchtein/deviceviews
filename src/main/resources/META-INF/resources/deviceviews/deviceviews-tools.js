// Tools (2027-01-02): a wrench with the settings pills (deviceviews-tabs.js, settings: true), the same on Annabelle's Home
// page and on devices.digitalstables.com. It opens a row of pills, one per tool; a tool is a page of its own in a frame.
//   var pill = DeviceViewsTools.pill({
//       box: function() { return element; },       // where the tools show; kept by the host, hidden and shown here
//       devices: function() { return [{name, latitude, longitude}]; },   // the places a tool can offer
//       close: function() { ... }                  // the "Close" link: back to the pill before (tabs.closeSettings)
//   });                                            // goes in DeviceViewsTabs' builtIn
// The frame lives on document.body and is laid over its slot, as Annabelle's Field Records frame is: her home page is
// redrawn every pulse, and a frame that is put back reloads, which would throw away what was being typed.
var DeviceViewsTools = (function() {
	var TOOLS = [
		{id: "solar-mount", name: "Solar Panel Mount", src: "/deviceviews/solarmount/calculator.html?v=20270102b"}
	];
	var WRENCH_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
		'<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>';

	function el(tag, cls, text) {
		var e = document.createElement(tag);
		if (cls) e.className = cls;
		if (text) e.textContent = text;
		return e;
	}

	function pill(o) {
		var chosen = null, holder = null, frame = null, slot = null, last = "", built = null;

		// calculator.html asks the page around it, or the page that opened it
		window.solarMountDevices = function() { return o.devices ? o.devices() : []; };

		function sync() {
			if (!holder) return;
			var place = "none";
			if (slot && document.body.contains(slot) && slot.offsetParent !== null) {
				var r = slot.getBoundingClientRect(), p = (holder.offsetParent || document.body).getBoundingClientRect();
				place = (r.top - p.top) + "|" + (r.left - p.left) + "|" + r.width + "|" + r.height;
			}
			if (place === last) return;
			last = place;
			if (place === "none") { holder.style.display = "none"; return; }
			var v = place.split("|"), s = holder.style;
			s.top = v[0] + "px"; s.left = v[1] + "px"; s.width = v[2] + "px"; s.height = v[3] + "px"; s.display = "block";
		}

		function open(tool) {
			chosen = tool;
			if (!holder) {
				holder = el("div");
				holder.style.cssText = "position:absolute;display:none;z-index:10";
				frame = el("iframe");
				frame.style.cssText = "width:100%;height:100%;border:0;border-radius:8px;display:block";
				holder.appendChild(frame);
				document.body.appendChild(holder);
				window.addEventListener("resize", sync);
				setInterval(sync, 300);   // follows the slot when the page above it changes height
			}
			frame.title = tool.name;
			if (frame.getAttribute("src") !== tool.src) frame.setAttribute("src", tool.src);
			draw();
		}

		function draw() {
			var box = o.box();
			if (!box) return;
			if (!built || !box.contains(built)) {
				built = el("div");
				built.appendChild(el("div", "dvt-pills"));
				built.appendChild(el("p", "dvt-empty", "Choose a tool."));
				slot = el("div");
				slot.style.cssText = "height:75vh;margin-top:10px";
				built.appendChild(slot);
				var foot = el("p");
				foot.style.margin = "6px 0 0";
				var own = el("a", null, "Open in its own tab");
				own.target = "_blank";
				own.rel = "opener";   // this site's own page; it asks here for the devices' places
				own.style.marginRight = "18px";
				foot.appendChild(own);
				var close = el("a", null, "\u00d7 Close");
				close.href = "#";
				close.addEventListener("click", function(e) { e.preventDefault(); if (o.close) o.close(); });
				foot.appendChild(close);
				built.appendChild(foot);
				box.textContent = "";
				box.appendChild(built);
			}
			var row = built.children[0], link = built.children[3].firstChild;
			row.textContent = "";
			TOOLS.forEach(function(t) {
				var b = el("button", "dvt-pill" + (t === chosen ? " dvt-on" : ""), t.name);
				b.type = "button";
				b.setAttribute("aria-pressed", String(t === chosen));
				b.addEventListener("click", function() { open(t); });
				row.appendChild(b);
			});
			built.children[1].hidden = !!chosen;
			slot.hidden = !chosen;
			link.hidden = !chosen;
			if (chosen) link.href = chosen.src;
			sync();
		}

		return {id: "tools", name: "Tools", settings: true, icon: WRENCH_SVG,
			show: function() { var box = o.box(); if (box) { box.hidden = false; draw(); } },
			hide: function() { var box = o.box(); if (box) box.hidden = true; sync(); }
		};
	}

	return {pill: pill};
})();
