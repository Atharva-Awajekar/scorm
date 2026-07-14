/**
 * Minimal SCORM 1.2 API Adapter (mock LMS)
 * ------------------------------------------------------------
 * This file plays the role of the LMS in a SCORM POC.
 *
 * A real SCORM course (Storyline, Rise, Captivate, etc.) will search
 * the browser window/frame hierarchy for an object called `window.API`.
 * Once found, it calls a fixed set of functions on it to report and
 * retrieve learner progress. This file IS that object.
 *
 * Persistence here uses localStorage, keyed by a course id, so
 * progress survives a page reload. Swap SAVE/LOAD for real fetch()
 * calls to a backend when you're ready to move past the POC.
 */

(function () {
  var STORAGE_KEY = "scorm_poc_data";

  // SCORM 1.2 error codes (subset). 0 = no error.
  var ERRORS = {
    "0": "No error",
    "101": "General exception",
    "201": "Invalid argument error",
    "301": "Not initialized",
    "401": "Not implemented error"
  };

  function loadFromStorage() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function saveToStorage(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      return true;
    } catch (e) {
      return false;
    }
  }

  var API = {
    // ----- internal state -----
    initialized: false,
    lastError: "0",

    // The CMI data model. This is the minimal SCORM 1.2 set needed
    // for a POC. A production adapter would implement the full model.
    cmi: {
      core: {
        lesson_status: "not attempted",
        lesson_location: "",
        score: { raw: "" },
        session_time: "00:00:00",
        exit: ""
      },
      suspend_data: ""
    },

    // ----- required SCORM 1.2 functions -----

    LMSInitialize: function (param) {
      if (this.initialized) {
        this.lastError = "101";
        return "false";
      }
      var saved = loadFromStorage();
      if (saved.cmi) {
        this.cmi = saved.cmi;
      }
      this.initialized = true;
      this.lastError = "0";
      log("LMSInitialize('') -> true");
      return "true";
    },

    LMSFinish: function (param) {
      if (!this.initialized) {
        this.lastError = "301";
        return "false";
      }
      this.LMSCommit("");
      this.initialized = false;
      this.lastError = "0";
      log("LMSFinish('') -> true");
      return "true";
    },

    LMSGetValue: function (element) {
      if (!this.initialized) {
        this.lastError = "301";
        return "";
      }
      var value = getByPath(this.cmi, element);
      this.lastError = "0";
      log("LMSGetValue('" + element + "') -> '" + value + "'");
      return value !== undefined ? String(value) : "";
    },

    LMSSetValue: function (element, value) {
      if (!this.initialized) {
        this.lastError = "301";
        return "false";
      }
      var ok = setByPath(this.cmi, element, value);
      this.lastError = ok ? "0" : "201";
      log("LMSSetValue('" + element + "', '" + value + "') -> " + ok);
      return ok ? "true" : "false";
    },

    LMSCommit: function (param) {
      if (!this.initialized) {
        this.lastError = "301";
        return "false";
      }
      var all = loadFromStorage();
      all.cmi = this.cmi;
      all.savedAt = new Date().toISOString();
      var ok = saveToStorage(all);
      this.lastError = "0";
      log("LMSCommit('') -> " + ok + " (persisted to localStorage)");
      return "true";
    },

    LMSGetLastError: function () {
      return this.lastError;
    },

    LMSGetErrorString: function (errorCode) {
      return ERRORS[errorCode] || "Unknown error";
    },

    LMSGetDiagnostic: function (errorCode) {
      return ERRORS[errorCode] || "Unknown error";
    }
  };

  // --- helpers: map dotted CMI element names to the cmi object ---
  // e.g. "cmi.core.lesson_status" -> API.cmi.core.lesson_status
  // e.g. "cmi.core.score.raw"     -> API.cmi.core.score.raw

  function getByPath(obj, path) {
    var parts = path.replace(/^cmi\./, "").split(".");
    var node = obj;
    for (var i = 0; i < parts.length; i++) {
      if (node == null) return undefined;
      node = node[parts[i]];
    }
    return node;
  }

  function setByPath(obj, path, value) {
    var parts = path.replace(/^cmi\./, "").split(".");
    var node = obj;
    for (var i = 0; i < parts.length - 1; i++) {
      if (node[parts[i]] === undefined) node[parts[i]] = {};
      node = node[parts[i]];
    }
    node[parts[parts.length - 1]] = value;
    return true;
  }

  function log(msg) {
    if (window.console) {
      console.log("[SCORM API]", msg);
    }
    var el = document.getElementById("scorm-log");
    if (el) {
      var line = document.createElement("div");
      line.textContent = msg;
      el.appendChild(line);
      el.scrollTop = el.scrollHeight;
    }
  }

  // Expose the API where SCORM 1.2 courses expect to find it.
  window.API = API;
})();
