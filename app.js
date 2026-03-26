"use strict";

(() => {
  const API_BASE = "/api";
  const SESSION_KEY = "smartfarm.session.v1";
  const DEFAULT_INTERVAL = 3000;
  const LIVE_POLL_INTERVAL = 2500;
  const AUTH_VIEWS = ["login", "signup"];
  const SECTION_NAMES = ["dashboard", "settings"];
  const WIDGET_TYPES = [
    { value: "gauge", label: "Gauge" },
    { value: "indicator", label: "Indicator" },
    { value: "toggle", label: "Button" },
    { value: "combo", label: "Gauge + Button" }
  ];
  const DEVICE_TYPES = [
    {
      id: "tank",
      label: "Tank Level Sensor",
      unit: "%",
      min: 0,
      max: 100,
      value: 78,
      mode: "sensor",
      widgetType: "gauge",
      protocol: "Wi-Fi",
      channel: "V1"
    },
    {
      id: "soil",
      label: "Soil Moisture Sensor",
      unit: "%",
      min: 0,
      max: 100,
      value: 41,
      mode: "sensor",
      widgetType: "indicator",
      protocol: "LoRa",
      channel: "V2"
    },
    {
      id: "ph",
      label: "pH Sensor",
      unit: "pH",
      min: 0,
      max: 14,
      value: 6.4,
      mode: "sensor",
      widgetType: "gauge",
      protocol: "Wi-Fi",
      channel: "V3"
    },
    {
      id: "pump",
      label: "Water Pump",
      unit: "L/min",
      min: 0,
      max: 80,
      value: 32,
      mode: "actuator",
      widgetType: "toggle",
      protocol: "Wi-Fi",
      channel: "V4"
    },
    {
      id: "valve",
      label: "Solenoid Valve",
      unit: "%",
      min: 0,
      max: 100,
      value: 100,
      mode: "actuator",
      widgetType: "toggle",
      protocol: "Zigbee",
      channel: "V5"
    },
    {
      id: "hybrid",
      label: "Fertigation Mixer",
      unit: "%",
      min: 0,
      max: 100,
      value: 62,
      mode: "hybrid",
      widgetType: "combo",
      protocol: "GSM",
      channel: "V6"
    },
    {
      id: "custom",
      label: "Custom Device",
      unit: "%",
      min: 0,
      max: 100,
      value: 50,
      mode: "sensor",
      widgetType: "indicator",
      protocol: "Bluetooth",
      channel: "V7"
    }
  ];
  const TYPE_LOOKUP = Object.fromEntries(DEVICE_TYPES.map((type) => [type.id, type]));

  const state = {
    users: [],
    currentUserId: "",
    authView: "login",
    activeSection: "dashboard",
    simulationTimer: null,
    simulationInterval: DEFAULT_INTERVAL,
    syncInFlight: false,
    telemetryPollTimer: null,
    telemetryPollInFlight: false
  };

  const refs = {
    authView: document.getElementById("authView"),
    workspace: document.getElementById("workspace"),
    loginTab: document.getElementById("loginTab"),
    signupTab: document.getElementById("signupTab"),
    loginForm: document.getElementById("loginForm"),
    signupForm: document.getElementById("signupForm"),
    authMessage: document.getElementById("authMessage"),
    navButtons: Array.from(document.querySelectorAll(".nav-button")),
    sections: Array.from(document.querySelectorAll("[data-section]")),
    modeStatus: document.getElementById("modeStatus"),
    onlineCount: document.getElementById("onlineCount"),
    accountName: document.getElementById("accountName"),
    accountEmail: document.getElementById("accountEmail"),
    logoutButton: document.getElementById("logoutButton"),
    welcomeHeading: document.getElementById("welcomeHeading"),
    farmNameHeading: document.getElementById("farmNameHeading"),
    lastActivity: document.getElementById("lastActivity"),
    simulationToggleButton: document.getElementById("simulationToggleButton"),
    resetDevicesButton: document.getElementById("resetDevicesButton"),
    summaryGrid: document.getElementById("summaryGrid"),
    deviceGrid: document.getElementById("deviceGrid"),
    insightList: document.getElementById("insightList"),
    profileForm: document.getElementById("profileForm"),
    deviceForm: document.getElementById("deviceForm"),
    deviceType: document.getElementById("deviceType"),
    widgetType: document.getElementById("widgetType"),
    deviceMode: document.getElementById("deviceMode"),
    deviceProtocol: document.getElementById("deviceProtocol"),
    deviceChannel: document.getElementById("deviceChannel"),
    deviceUnit: document.getElementById("deviceUnit"),
    deviceMin: document.getElementById("deviceMin"),
    deviceMax: document.getElementById("deviceMax"),
    deviceValue: document.getElementById("deviceValue"),
    deviceHardwareId: document.getElementById("deviceHardwareId"),
    deviceTransport: document.getElementById("deviceTransport"),
    deviceEndpoint: document.getElementById("deviceEndpoint"),
    deviceStream: document.getElementById("deviceStream"),
    devicePayloadPath: document.getElementById("devicePayloadPath"),
    deviceAuthType: document.getElementById("deviceAuthType"),
    deviceAuthToken: document.getElementById("deviceAuthToken"),
    deviceUsername: document.getElementById("deviceUsername"),
    devicePasswordKey: document.getElementById("devicePassword"),
    deviceUpdateInterval: document.getElementById("deviceUpdateInterval"),
    deviceSensorModel: document.getElementById("deviceSensorModel"),
    deviceDataPin: document.getElementById("deviceDataPin"),
    deviceTriggerPin: document.getElementById("deviceTriggerPin"),
    deviceEchoPin: document.getElementById("deviceEchoPin"),
    deviceTankHeight: document.getElementById("deviceTankHeight"),
    deviceEmptyDistance: document.getElementById("deviceEmptyDistance"),
    deviceFullDistance: document.getElementById("deviceFullDistance"),
    deviceOffset: document.getElementById("deviceOffset"),
    deviceIntegrationNote: document.getElementById("deviceTransportNotes"),
    simulationStatus: document.getElementById("simulationStatus"),
    simulationInterval: document.getElementById("simulationInterval"),
    exportConfigButton: document.getElementById("exportConfigButton"),
    importConfigButton: document.getElementById("importConfigButton"),
    importConfigInput: document.getElementById("importConfigInput"),
    deviceRegistry: document.getElementById("deviceRegistry")
  };

  void init();

  async function init() {
    populateDeviceTypeOptions();
    bindEvents();

    const storedInterval = Number(refs.simulationInterval.value);
    state.simulationInterval = Number.isFinite(storedInterval) ? storedInterval : DEFAULT_INTERVAL;

    if (loadSessionUserId()) {
      try {
        const existingUser = await fetchSessionUser();
        setCurrentUser(existingUser);
        showWorkspace();
        return;
      } catch (error) {
        clearSessionUserId();
        state.users = [];
        state.currentUserId = "";
      }
    }

    applyAuthView("login");
    showAuth();
  }

  function bindEvents() {
    refs.loginTab.addEventListener("click", () => applyAuthView("login"));
    refs.signupTab.addEventListener("click", () => applyAuthView("signup"));
    refs.loginForm.addEventListener("submit", handleLoginSubmit);
    refs.signupForm.addEventListener("submit", handleSignupSubmit);
    refs.profileForm.addEventListener("submit", handleProfileSubmit);
    refs.deviceForm.addEventListener("submit", handleDeviceSubmit);
    refs.logoutButton.addEventListener("click", handleLogout);
    refs.resetDevicesButton.addEventListener("click", handleResetDevices);
    refs.simulationToggleButton.addEventListener("click", toggleSimulation);
    refs.simulationInterval.addEventListener("change", handleIntervalChange);
    refs.exportConfigButton.addEventListener("click", handleExportConfig);
    refs.importConfigButton.addEventListener("click", () => refs.importConfigInput.click());
    refs.importConfigInput.addEventListener("change", handleImportConfig);
    refs.deviceType.addEventListener("change", handleDeviceTypeChange);
    refs.deviceGrid.addEventListener("click", handleDashboardAction);
    refs.deviceGrid.addEventListener("change", handleDashboardAction);
    refs.deviceRegistry.addEventListener("change", handleRegistryChange);
    refs.deviceRegistry.addEventListener("click", handleRegistryClick);

    refs.navButtons.forEach((button) => {
      button.addEventListener("click", () => applySection(button.dataset.sectionTarget));
    });
  }

  function loadSessionUserId() {
    try {
      return localStorage.getItem(SESSION_KEY) || "";
    } catch (error) {
      return "";
    }
  }

  function saveSessionUserId(userId) {
    try {
      localStorage.setItem(SESSION_KEY, userId);
    } catch (error) {
      console.warn("SmartFarm could not save the current session.", error);
    }
  }

  function clearSessionUserId() {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch (error) {
      console.warn("SmartFarm could not clear the current session.", error);
    }
  }

  async function apiRequest(path, options) {
    const settings = options || {};
    const headers = {
      Accept: "application/json",
      ...(settings.body ? { "Content-Type": "application/json" } : {}),
      ...(settings.headers || {})
    };
    const token = loadSessionUserId();
    if (settings.auth !== false && token) {
      headers.Authorization = `Bearer ${token}`;
    }

    let response;
    try {
      response = await fetch(`${API_BASE}${path}`, {
        method: settings.method || "GET",
        headers,
        body: settings.body ? JSON.stringify(settings.body) : undefined
      });
    } catch (error) {
      throw new Error("Could not reach the SmartFarm backend.");
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 && settings.auth !== false) {
        clearSessionUserId();
        state.users = [];
        state.currentUserId = "";
      }
      throw new Error(data.error || "Request failed.");
    }

    return data;
  }

  async function fetchSessionUser() {
    const data = await apiRequest("/auth/session");
    return data.user;
  }

  async function loginUser(email, password) {
    const data = await apiRequest("/auth/login", {
      method: "POST",
      auth: false,
      body: { email, password }
    });
    saveSessionUserId(data.token);
    return data.user;
  }

  async function signupUser(profile) {
    const data = await apiRequest("/auth/signup", {
      method: "POST",
      auth: false,
      body: profile
    });
    saveSessionUserId(data.token);
    return data.user;
  }

  async function logoutUser() {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
    } catch (error) {
    }
  }

  async function saveProfileToServer(profile) {
    const data = await apiRequest("/profile", {
      method: "PATCH",
      body: profile
    });
    return data.user;
  }

  async function createDeviceOnServer(device) {
    const data = await apiRequest("/devices", {
      method: "POST",
      body: { device }
    });
    return data.user;
  }

  async function updateDeviceOnServer(deviceId, changes) {
    const data = await apiRequest(`/devices/${deviceId}`, {
      method: "PATCH",
      body: { changes }
    });
    return data.user;
  }

  async function deleteDeviceOnServer(deviceId) {
    const data = await apiRequest(`/devices/${deviceId}`, {
      method: "DELETE"
    });
    return data.user;
  }

  async function resetDevicesOnServer() {
    const data = await apiRequest("/devices/reset-samples", {
      method: "POST",
      body: {}
    });
    return data.user;
  }

  async function importDevicesOnServer(payload) {
    const data = await apiRequest("/devices/import", {
      method: "POST",
      body: payload
    });
    return data.user;
  }

  async function syncSimulationOnServer(devices) {
    const data = await apiRequest("/devices/sync", {
      method: "POST",
      body: {
        devices: devices.map((device) => ({
          id: device.id,
          value: device.value,
          connected: device.connected,
          outputState: device.outputState
        }))
      }
    });
    return data.user;
  }

  function startTelemetryPolling() {
    const user = getCurrentUser();
    if (!user) {
      return;
    }

    stopTelemetryPolling();
    state.telemetryPollTimer = window.setInterval(() => {
      void pollLiveTelemetry();
    }, LIVE_POLL_INTERVAL);
  }

  function stopTelemetryPolling() {
    if (state.telemetryPollTimer) {
      window.clearInterval(state.telemetryPollTimer);
      state.telemetryPollTimer = null;
    }
    state.telemetryPollInFlight = false;
  }

  async function pollLiveTelemetry() {
    if (state.telemetryPollInFlight || refs.workspace.classList.contains("hidden")) {
      return;
    }

    const currentUser = getCurrentUser();
    if (!currentUser || !loadSessionUserId()) {
      stopTelemetryPolling();
      return;
    }

    state.telemetryPollInFlight = true;

    try {
      const nextUser = await fetchSessionUser();
      applyRemoteUserUpdate(nextUser);
    } catch (error) {
      if (!loadSessionUserId()) {
        stopTelemetryPolling();
        showAuth();
        return;
      }
      setLastActivity(error instanceof Error ? error.message : "Live telemetry unavailable.");
    } finally {
      state.telemetryPollInFlight = false;
    }
  }

  function applyRemoteUserUpdate(nextUser) {
    const currentUser = getCurrentUser();
    const normalizedUser = normalizeUser(nextUser);
    if (!normalizedUser) {
      return;
    }

    if (
      currentUser
      && currentUser.id === normalizedUser.id
      && currentUser.lastUpdatedAt === normalizedUser.lastUpdatedAt
    ) {
      return;
    }

    const shouldRerender = needsWorkspaceRerender(currentUser, normalizedUser);
    setCurrentUser(normalizedUser);

    if (refs.workspace.classList.contains("hidden")) {
      return;
    }

    const updatedUser = getCurrentUser();
    if (!updatedUser) {
      return;
    }

    if (shouldRerender) {
      renderWorkspace();
    } else {
      refreshLiveWorkspace(updatedUser);
      refs.lastActivity.textContent = formatActivity(updatedUser.lastUpdatedAt);
    }
  }

  function needsWorkspaceRerender(currentUser, nextUser) {
    if (!currentUser) {
      return true;
    }

    if (
      currentUser.id !== nextUser.id
      || currentUser.name !== nextUser.name
      || currentUser.farmName !== nextUser.farmName
      || currentUser.location !== nextUser.location
      || currentUser.email !== nextUser.email
      || currentUser.devices.length !== nextUser.devices.length
    ) {
      return true;
    }

    const currentLayout = currentUser.devices.map((device) => `${device.id}:${device.widgetType}:${device.mode}`).join("|");
    const nextLayout = nextUser.devices.map((device) => `${device.id}:${device.widgetType}:${device.mode}`).join("|");
    return currentLayout !== nextLayout;
  }

  function createUser(profile, devices) {
    const timestamp = new Date().toISOString();
    return normalizeUser({
      id: createId("user"),
      name: profile.name,
      farmName: profile.farmName,
      location: profile.location,
      email: normalizeEmail(profile.email),
      password: profile.password,
      createdAt: timestamp,
      lastUpdatedAt: timestamp,
      devices: Array.isArray(devices) ? devices : []
    });
  }

  function createSampleDevices() {
    return [
      normalizeDevice({
        name: "Main Tank Level",
        zone: "Water Storage",
        type: "tank",
        widgetType: "gauge",
        hardwareId: "ESP32-TANK-01",
        protocol: "Wi-Fi",
        channel: "V1",
        mode: "sensor",
        unit: "%",
        min: 0,
        max: 100,
        value: 78,
        connected: true,
        outputState: false
      }),
      normalizeDevice({
        name: "Field 4 Soil Moisture",
        zone: "North Bed",
        type: "soil",
        widgetType: "indicator",
        hardwareId: "LORA-SOIL-04",
        protocol: "LoRa",
        channel: "V2",
        mode: "sensor",
        unit: "%",
        min: 0,
        max: 100,
        value: 41,
        connected: true,
        outputState: false
      }),
      normalizeDevice({
        name: "Nutrient pH",
        zone: "Mixing Bay",
        type: "ph",
        widgetType: "gauge",
        hardwareId: "PH-MIX-02",
        protocol: "Wi-Fi",
        channel: "V3",
        mode: "sensor",
        unit: "pH",
        min: 0,
        max: 14,
        value: 6.4,
        connected: true,
        outputState: false
      }),
      normalizeDevice({
        name: "Irrigation Pump A",
        zone: "Pump House",
        type: "pump",
        widgetType: "toggle",
        hardwareId: "PUMP-A-01",
        protocol: "Wi-Fi",
        channel: "V4",
        mode: "actuator",
        unit: "L/min",
        min: 0,
        max: 80,
        value: 32,
        connected: true,
        outputState: false
      }),
      normalizeDevice({
        name: "Valve Line 1",
        zone: "Zone A",
        type: "valve",
        widgetType: "toggle",
        hardwareId: "VALVE-A-01",
        protocol: "Zigbee",
        channel: "V5",
        mode: "actuator",
        unit: "%",
        min: 0,
        max: 100,
        value: 100,
        connected: true,
        outputState: true
      }),
      normalizeDevice({
        name: "Fertigation Mixer",
        zone: "Blend Station",
        type: "hybrid",
        widgetType: "combo",
        hardwareId: "MIX-CTRL-01",
        protocol: "GSM",
        channel: "V6",
        mode: "hybrid",
        unit: "%",
        min: 0,
        max: 100,
        value: 62,
        connected: false,
        outputState: false
      })
    ];
  }

  function getTypeAdvancedDefaults(typeId) {
    switch (typeId) {
      case "tank":
        return {
          connection: {
            transport: "MQTT",
            endpoint: "mqtt://broker.smartfarm.local:1883",
            stream: "farm/tanks/main/level",
            payloadPath: "level",
            authType: "none",
            authToken: "",
            username: "",
            passwordKey: "",
            updateInterval: 15
          },
          sensorConfig: {
            model: "JSN-SR04T",
            dataPin: "",
            triggerPin: "GPIO5",
            echoPin: "GPIO18"
          },
          calibration: {
            tankHeight: 180,
            emptyDistance: 160,
            fullDistance: 20,
            offset: 0
          },
          integrationNote: "Controller should publish computed water level for the tank widget."
        };
      case "soil":
        return {
          connection: {
            transport: "MQTT",
            endpoint: "mqtt://broker.smartfarm.local:1883",
            stream: "farm/beds/north/moisture",
            payloadPath: "moisture",
            authType: "none",
            authToken: "",
            username: "",
            passwordKey: "",
            updateInterval: 20
          },
          sensorConfig: {
            model: "Capacitive Soil Sensor v1.2",
            dataPin: "GPIO34",
            triggerPin: "",
            echoPin: ""
          },
          calibration: {
            tankHeight: 0,
            emptyDistance: 0,
            fullDistance: 0,
            offset: 0
          },
          integrationNote: "Send normalized moisture percentage from the ADC reader."
        };
      case "ph":
        return {
          connection: {
            transport: "MQTT",
            endpoint: "mqtt://broker.smartfarm.local:1883",
            stream: "farm/nutrients/ph",
            payloadPath: "ph",
            authType: "none",
            authToken: "",
            username: "",
            passwordKey: "",
            updateInterval: 30
          },
          sensorConfig: {
            model: "Analog pH Probe",
            dataPin: "GPIO35",
            triggerPin: "",
            echoPin: ""
          },
          calibration: {
            tankHeight: 0,
            emptyDistance: 0,
            fullDistance: 0,
            offset: 0
          },
          integrationNote: "Apply probe calibration in firmware before publishing pH."
        };
      case "pump":
        return {
          connection: {
            transport: "MQTT",
            endpoint: "mqtt://broker.smartfarm.local:1883",
            stream: "farm/pumps/main/state",
            payloadPath: "state",
            authType: "none",
            authToken: "",
            username: "",
            passwordKey: "",
            updateInterval: 5
          },
          sensorConfig: {
            model: "Relay Module",
            dataPin: "GPIO26",
            triggerPin: "",
            echoPin: ""
          },
          calibration: {
            tankHeight: 0,
            emptyDistance: 0,
            fullDistance: 0,
            offset: 0
          },
          integrationNote: "Publish actuator state and optional flow feedback from the pump controller."
        };
      case "valve":
        return {
          connection: {
            transport: "MQTT",
            endpoint: "mqtt://broker.smartfarm.local:1883",
            stream: "farm/valves/line1/state",
            payloadPath: "state",
            authType: "none",
            authToken: "",
            username: "",
            passwordKey: "",
            updateInterval: 5
          },
          sensorConfig: {
            model: "Solenoid Driver",
            dataPin: "GPIO27",
            triggerPin: "",
            echoPin: ""
          },
          calibration: {
            tankHeight: 0,
            emptyDistance: 0,
            fullDistance: 0,
            offset: 0
          },
          integrationNote: "Publish open or closed state and any fault flag from the driver."
        };
      case "hybrid":
        return {
          connection: {
            transport: "MQTT",
            endpoint: "mqtt://broker.smartfarm.local:1883",
            stream: "farm/fertigation/mixer",
            payloadPath: "mixLevel",
            authType: "none",
            authToken: "",
            username: "",
            passwordKey: "",
            updateInterval: 10
          },
          sensorConfig: {
            model: "Flow + Relay Controller",
            dataPin: "GPIO32",
            triggerPin: "",
            echoPin: ""
          },
          calibration: {
            tankHeight: 0,
            emptyDistance: 0,
            fullDistance: 0,
            offset: 0
          },
          integrationNote: "Publish both sensor feedback and command acknowledgement from the mixer node."
        };
      default:
        return {
          connection: {
            transport: "MQTT",
            endpoint: "mqtt://broker.smartfarm.local:1883",
            stream: "farm/devices/custom",
            payloadPath: "value",
            authType: "none",
            authToken: "",
            username: "",
            passwordKey: "",
            updateInterval: 15
          },
          sensorConfig: {
            model: "Custom Sensor",
            dataPin: "",
            triggerPin: "",
            echoPin: ""
          },
          calibration: {
            tankHeight: 0,
            emptyDistance: 0,
            fullDistance: 0,
            offset: 0
          },
          integrationNote: "Map the incoming payload to the dashboard value field."
        };
    }
  }

  function normalizeUser(user) {
    if (!user || typeof user !== "object") {
      return null;
    }

    const normalizedEmail = normalizeEmail(user.email);
    if (!normalizedEmail) {
      return null;
    }

    const defaultDevices = normalizedEmail === "demo@smartfarm.app" ? createSampleDevices() : [];

    const timestamp = new Date().toISOString();
    return {
      id: typeof user.id === "string" && user.id ? user.id : createId("user"),
      name: safeText(user.name, "Farm Operator"),
      farmName: safeText(user.farmName, "SmartFarm Control"),
      location: safeText(user.location, "Greenhouse A"),
      email: normalizedEmail,
      createdAt: user.createdAt || timestamp,
      lastUpdatedAt: user.lastUpdatedAt || timestamp,
      devices: Array.isArray(user.devices) ? user.devices.map(normalizeDevice).filter(Boolean) : defaultDevices
    };
  }

  function normalizeDevice(device) {
    if (!device || typeof device !== "object") {
      return null;
    }

    const typeId = TYPE_LOOKUP[device.type] ? device.type : "custom";
    const typeMeta = TYPE_LOOKUP[typeId];
    const advancedDefaults = getTypeAdvancedDefaults(typeId);
    const min = toNumber(device.min, typeMeta.min);
    const rawMax = toNumber(device.max, typeMeta.max);
    const max = rawMax > min ? rawMax : min + 1;
    const mode = ["sensor", "actuator", "hybrid"].includes(device.mode) ? device.mode : typeMeta.mode;
    const widgetType = WIDGET_TYPES.some((option) => option.value === device.widgetType)
      ? device.widgetType
      : typeMeta.widgetType;
    const connectionSource = device.connection && typeof device.connection === "object" ? device.connection : {};
    const sensorSource = device.sensorConfig && typeof device.sensorConfig === "object" ? device.sensorConfig : {};
    const calibrationSource = device.calibration && typeof device.calibration === "object" ? device.calibration : {};

    const normalizedDevice = {
      id: typeof device.id === "string" && device.id ? device.id : createId("device"),
      name: safeText(device.name, typeMeta.label),
      zone: safeText(device.zone, "Field Cluster"),
      type: typeId,
      widgetType,
      hardwareId: safeText(device.hardwareId, `${typeId.toUpperCase()}-${Math.floor(Math.random() * 900 + 100)}`),
      protocol: safeText(device.protocol, typeMeta.protocol),
      channel: safeText(device.channel, typeMeta.channel),
      mode,
      unit: safeText(device.unit, typeMeta.unit),
      min,
      max,
      value: clamp(toNumber(device.value, typeMeta.value), min, max),
      connected: toBoolean(device.connected, true),
      outputState: toBoolean(device.outputState, false),
      connection: {
        transport: safeText(connectionSource.transport || device.transport, advancedDefaults.connection.transport),
        endpoint: safeText(connectionSource.endpoint || device.endpoint, advancedDefaults.connection.endpoint),
        stream: safeText(connectionSource.stream || device.stream, advancedDefaults.connection.stream),
        payloadPath: safeText(connectionSource.payloadPath || device.payloadPath, advancedDefaults.connection.payloadPath),
        authType: ["none", "token", "userpass"].includes(connectionSource.authType || device.authType)
          ? (connectionSource.authType || device.authType)
          : advancedDefaults.connection.authType,
        authToken: safeText(connectionSource.authToken || device.authToken, advancedDefaults.connection.authToken),
        username: safeText(connectionSource.username || device.username, advancedDefaults.connection.username),
        passwordKey: safeText(connectionSource.passwordKey || device.passwordKey, advancedDefaults.connection.passwordKey),
        updateInterval: Math.max(1, toNumber(connectionSource.updateInterval || device.updateInterval, advancedDefaults.connection.updateInterval))
      },
      sensorConfig: {
        model: safeText(sensorSource.model || device.sensorModel, advancedDefaults.sensorConfig.model),
        dataPin: safeText(sensorSource.dataPin || device.dataPin, advancedDefaults.sensorConfig.dataPin),
        triggerPin: safeText(sensorSource.triggerPin || device.triggerPin, advancedDefaults.sensorConfig.triggerPin),
        echoPin: safeText(sensorSource.echoPin || device.echoPin, advancedDefaults.sensorConfig.echoPin)
      },
      calibration: {
        tankHeight: toNumber(calibrationSource.tankHeight || device.tankHeight, advancedDefaults.calibration.tankHeight),
        emptyDistance: toNumber(calibrationSource.emptyDistance || device.emptyDistance, advancedDefaults.calibration.emptyDistance),
        fullDistance: toNumber(calibrationSource.fullDistance || device.fullDistance, advancedDefaults.calibration.fullDistance),
        offset: toNumber(calibrationSource.offset || device.offset, advancedDefaults.calibration.offset)
      },
      integrationNote: safeText(device.integrationNote, advancedDefaults.integrationNote),
      updatedAt: device.updatedAt || new Date().toISOString()
    };

    syncDeviceModeState(normalizedDevice);
    return normalizedDevice;
  }

  async function handleLoginSubmit(event) {
    event.preventDefault();

    const formData = new FormData(refs.loginForm);
    const email = normalizeEmail(formData.get("email"));
    const password = safeText(formData.get("password"), "");

    try {
      const user = await loginUser(email, password);
      setCurrentUser(user);
      refs.loginForm.reset();
      showWorkspace();
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : "Login failed.", true);
    }
  }

  async function handleSignupSubmit(event) {
    event.preventDefault();

    const formData = new FormData(refs.signupForm);
    const email = normalizeEmail(formData.get("email"));
    const password = safeText(formData.get("password"), "");
    if (password.length < 6) {
      setAuthMessage("Password must be at least 6 characters.", true);
      return;
    }

    try {
      const newUser = await signupUser({
        name: formData.get("name"),
        farmName: formData.get("farmName"),
        location: formData.get("location"),
        email,
        password
      });
      setCurrentUser(newUser);
      refs.signupForm.reset();
      showWorkspace();
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : "Sign up failed.", true);
    }
  }

  async function handleProfileSubmit(event) {
    event.preventDefault();

    const user = getCurrentUser();
    if (!user) {
      return;
    }

    const formData = new FormData(refs.profileForm);
    try {
      const updatedUser = await saveProfileToServer({
        name: formData.get("name"),
        farmName: formData.get("farmName"),
        location: formData.get("location"),
        email: formData.get("email")
      });
      setCurrentUser(updatedUser);
      renderWorkspace();
      setLastActivity("Profile saved.");
    } catch (error) {
      setLastActivity(error instanceof Error ? error.message : "Profile save failed.");
    }
  }

  async function handleDeviceSubmit(event) {
    event.preventDefault();

    const user = getCurrentUser();
    if (!user) {
      return;
    }

    const formData = new FormData(refs.deviceForm);
    const mode = String(formData.get("mode"));
    const minValue = toNumber(formData.get("min"), 0);
    const currentValue = toNumber(formData.get("value"), minValue);
    const devicePayload = {
      name: formData.get("name"),
      zone: formData.get("zone"),
      type: formData.get("type"),
      widgetType: formData.get("widgetType"),
      hardwareId: formData.get("hardwareId"),
      protocol: formData.get("protocol"),
      channel: formData.get("channel"),
      mode,
      unit: formData.get("unit"),
      min: formData.get("min"),
      max: formData.get("max"),
      value: formData.get("value"),
      connected: formData.get("connected"),
      outputState: mode === "actuator" || mode === "hybrid" ? currentValue > minValue : false,
      connection: {
        transport: formData.get("transport"),
        endpoint: formData.get("endpoint"),
        stream: formData.get("stream"),
        payloadPath: formData.get("payloadPath"),
        authType: formData.get("authType"),
        authToken: formData.get("authToken"),
        username: formData.get("username"),
        passwordKey: formData.get("passwordKey"),
        updateInterval: formData.get("updateInterval")
      },
      sensorConfig: {
        model: formData.get("sensorModel"),
        dataPin: formData.get("dataPin"),
        triggerPin: formData.get("triggerPin"),
        echoPin: formData.get("echoPin")
      },
      calibration: {
        tankHeight: formData.get("tankHeight"),
        emptyDistance: formData.get("emptyDistance"),
        fullDistance: formData.get("fullDistance"),
        offset: formData.get("offset")
      },
      integrationNote: formData.get("integrationNote")
    };

    try {
      const updatedUser = await createDeviceOnServer(devicePayload);
      const normalizedDevice = normalizeDevice(devicePayload);
      setCurrentUser(updatedUser);
      refs.deviceForm.reset();
      setDeviceFormDefaults(refs.deviceType.value || "tank");
      renderWorkspace();
      applySection("settings");
      setLastActivity(`Added device ${normalizedDevice.name}.`);
    } catch (error) {
      setLastActivity(error instanceof Error ? error.message : "Device creation failed.");
    }
  }

  async function handleLogout() {
    await logoutUser();
    stopSimulation();
    stopTelemetryPolling();
    state.users = [];
    state.currentUserId = "";
    clearSessionUserId();
    applyAuthView("login");
    showAuth();
  }

  async function handleResetDevices() {
    const user = getCurrentUser();
    if (!user) {
      return;
    }

    const hadDevices = user.devices.length > 0;
    const confirmMessage = user.devices.length
      ? "Replace this dashboard with the sample device set?"
      : "Load the sample device set into this empty dashboard?";

    if (!window.confirm(confirmMessage)) {
      return;
    }

    try {
      const updatedUser = await resetDevicesOnServer();
      setCurrentUser(updatedUser);
      renderWorkspace();
      setLastActivity(hadDevices ? "Sample devices reloaded." : "Sample devices loaded.");
    } catch (error) {
      setLastActivity(error instanceof Error ? error.message : "Could not load sample devices.");
    }
  }

  function handleIntervalChange() {
    const nextInterval = Number(refs.simulationInterval.value);
    state.simulationInterval = Number.isFinite(nextInterval) ? nextInterval : DEFAULT_INTERVAL;
    if (state.simulationTimer) {
      startSimulation();
    }
  }

  function handleExportConfig() {
    const user = getCurrentUser();
    if (!user) {
      return;
    }

    const exportPayload = {
      app: "SmartFarm",
      exportedAt: new Date().toISOString(),
      profile: {
        name: user.name,
        farmName: user.farmName,
        location: user.location,
        email: user.email
      },
      devices: user.devices,
      simulationInterval: state.simulationInterval
    };

    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${slugify(user.farmName)}-config.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setLastActivity("Configuration exported.");
  }

  async function handleImportConfig(event) {
    const user = getCurrentUser();
    const file = event.target.files && event.target.files[0];
    if (!user || !file) {
      return;
    }

    try {
      const rawText = await file.text();
      const payload = JSON.parse(rawText);
      const importedDevices = Array.isArray(payload.devices) ? payload.devices.map(normalizeDevice).filter(Boolean) : [];
      if (!importedDevices.length) {
        throw new Error("No devices");
      }

      const updatedUser = await importDevicesOnServer({
        devices: importedDevices,
        profile: payload.profile && typeof payload.profile === "object" ? payload.profile : {}
      });
      setCurrentUser(updatedUser);

      if (Number.isFinite(Number(payload.simulationInterval))) {
        state.simulationInterval = Number(payload.simulationInterval);
        refs.simulationInterval.value = String(state.simulationInterval);
        if (!refs.simulationInterval.value) {
          state.simulationInterval = DEFAULT_INTERVAL;
          refs.simulationInterval.value = String(DEFAULT_INTERVAL);
        }
      }

      if (state.simulationTimer) {
        startSimulation();
      }

      renderWorkspace();
      setLastActivity(`Imported ${importedDevices.length} devices.`);
    } catch (error) {
      setLastActivity(error instanceof Error ? error.message : "Import failed. Use a SmartFarm JSON export.");
    } finally {
      refs.importConfigInput.value = "";
    }
  }

  function handleDeviceTypeChange() {
    setDeviceFormDefaults(refs.deviceType.value);
  }

  async function handleDashboardAction(event) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }

    const user = getCurrentUser();
    if (!user) {
      return;
    }

    const deviceId = target.dataset.deviceId;
    if (!deviceId) {
      return;
    }

    const device = user.devices.find((item) => item.id === deviceId);
    if (!device) {
      return;
    }

    if (target.dataset.action === "set-output") {
      try {
        const nextOutputState = target.dataset.value === "true";
        const updatedUser = await updateDeviceOnServer(device.id, {
          outputState: nextOutputState
        });
        setCurrentUser(updatedUser);
        refreshLiveWorkspace(getCurrentUser());
        setLastActivity(`Updated ${device.name}.`);
      } catch (error) {
        setLastActivity(error instanceof Error ? error.message : "Device update failed.");
      }
      return;
    }

    if (target.dataset.action === "set-value" && target instanceof HTMLInputElement) {
      try {
        const nextValue = clamp(toNumber(target.value, device.value), device.min, device.max);
        const changes = {
          value: nextValue,
          outputState: device.mode !== "sensor" ? nextValue > device.min : device.outputState
        };
        const updatedUser = await updateDeviceOnServer(device.id, changes);
        setCurrentUser(updatedUser);
        refreshLiveWorkspace(getCurrentUser());
        setLastActivity(`Adjusted ${device.name}.`);
      } catch (error) {
        setLastActivity(error instanceof Error ? error.message : "Device adjustment failed.");
      }
    }
  }

  async function handleRegistryChange(event) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }

    const user = getCurrentUser();
    if (!user) {
      return;
    }

    const deviceId = target.dataset.deviceId;
    const field = target.dataset.field;
    if (!deviceId || !field) {
      return;
    }

    const device = user.devices.find((item) => item.id === deviceId);
    if (!device) {
      return;
    }

    if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement) {
      try {
        const changes = buildDeviceFieldPatch(device, field, target.value);
        const updatedUser = await updateDeviceOnServer(device.id, changes);
        setCurrentUser(updatedUser);
        if (field === "widgetType" || field === "mode") {
          renderWorkspace();
        } else {
          refreshLiveWorkspace(getCurrentUser());
        }
        setLastActivity(`Saved ${device.name} settings.`);
      } catch (error) {
        setLastActivity(error instanceof Error ? error.message : "Device settings save failed.");
      }
    }
  }

  async function handleRegistryClick(event) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }

    if (target.dataset.action !== "delete-device") {
      return;
    }

    const user = getCurrentUser();
    if (!user) {
      return;
    }

    const deviceId = target.dataset.deviceId;
    const device = user.devices.find((item) => item.id === deviceId);
    if (!device) {
      return;
    }

    try {
      const updatedUser = await deleteDeviceOnServer(deviceId);
      setCurrentUser(updatedUser);
      renderWorkspace();
      setLastActivity(`Removed ${device.name}.`);
    } catch (error) {
      setLastActivity(error instanceof Error ? error.message : "Device removal failed.");
    }
  }

  function buildDeviceFieldPatch(device, field, rawValue) {
    const changes = {};
    switch (field) {
      case "widgetType":
        changes.widgetType = WIDGET_TYPES.some((option) => option.value === rawValue) ? rawValue : device.widgetType;
        break;
      case "mode":
        changes.mode = ["sensor", "actuator", "hybrid"].includes(rawValue) ? rawValue : device.mode;
        break;
      case "connected":
        changes.connected = rawValue === "true";
        break;
      case "outputState":
        changes.outputState = rawValue === "true";
        break;
      case "value":
        changes.value = clamp(toNumber(rawValue, device.value), device.min, device.max);
        if (device.mode !== "sensor") {
          changes.outputState = changes.value > device.min;
        }
        break;
      default:
        break;
    }

    if (Object.prototype.hasOwnProperty.call(changes, "mode")) {
      const nextMode = changes.mode;
      if (nextMode === "sensor") {
        changes.outputState = false;
      } else if (nextMode === "actuator") {
        const nextOutput = Object.prototype.hasOwnProperty.call(changes, "outputState")
          ? changes.outputState
          : device.outputState;
        changes.value = nextOutput ? device.max : device.min;
      }
    } else if (Object.prototype.hasOwnProperty.call(changes, "outputState") && device.mode === "actuator") {
      changes.value = changes.outputState ? device.max : device.min;
    }

    return changes;
  }

  function toggleSimulation() {
    const user = getCurrentUser();
    if (!user) {
      return;
    }

    if (state.simulationTimer) {
      stopSimulation();
      refreshLiveWorkspace(user);
      setLastActivity("Simulator paused.");
      return;
    }

    startSimulation();
    refreshLiveWorkspace(user);
    setLastActivity("Simulator started.");
  }

  function startSimulation() {
    stopSimulation();
    state.simulationTimer = window.setInterval(runSimulationTick, state.simulationInterval);
  }

  function stopSimulation() {
    if (state.simulationTimer) {
      window.clearInterval(state.simulationTimer);
      state.simulationTimer = null;
    }
  }

  async function runSimulationTick() {
    const user = getCurrentUser();
    if (!user) {
      stopSimulation();
      return;
    }
    if (state.syncInFlight) {
      return;
    }

    state.syncInFlight = true;
    user.devices = user.devices.map((device) => simulateDevice(device));
    user.lastUpdatedAt = new Date().toISOString();

    try {
      const updatedUser = await syncSimulationOnServer(user.devices);
      setCurrentUser(updatedUser);
      window.requestAnimationFrame(() => {
        refreshLiveWorkspace(getCurrentUser());
        setLastActivity("Simulation synced.");
      });
    } catch (error) {
      stopSimulation();
      setLastActivity(error instanceof Error ? error.message : "Simulation sync failed.");
    } finally {
      state.syncInFlight = false;
    }
  }

  function simulateDevice(device) {
    const nextDevice = { ...device };
    const span = nextDevice.max - nextDevice.min;

    if (Math.random() < 0.06) {
      nextDevice.connected = !nextDevice.connected;
    }

    if (nextDevice.mode === "sensor") {
      const shift = span * (Math.random() * 0.08 - 0.04);
      nextDevice.value = clamp(nextDevice.value + shift, nextDevice.min, nextDevice.max);
    } else if (nextDevice.mode === "actuator") {
      if (Math.random() < 0.12) {
        nextDevice.outputState = !nextDevice.outputState;
      }
      nextDevice.value = nextDevice.outputState ? nextDevice.max : nextDevice.min;
    } else {
      if (Math.random() < 0.1) {
        nextDevice.outputState = !nextDevice.outputState;
      }
      const shift = span * (Math.random() * 0.12 - 0.06);
      const baseline = nextDevice.outputState ? nextDevice.value + shift : nextDevice.value - Math.abs(shift);
      nextDevice.value = clamp(baseline, nextDevice.min, nextDevice.max);
    }

    nextDevice.updatedAt = new Date().toISOString();
    return nextDevice;
  }

  function populateDeviceTypeOptions() {
    refs.deviceType.innerHTML = DEVICE_TYPES.map(
      (type) => `<option value="${type.id}">${escapeHtml(type.label)}</option>`
    ).join("");

    setDeviceFormDefaults("tank");
  }

  function setDeviceFormDefaults(typeId) {
    const typeMeta = TYPE_LOOKUP[typeId] || TYPE_LOOKUP.tank;
    const advancedDefaults = getTypeAdvancedDefaults(typeMeta.id);
    refs.deviceType.value = typeMeta.id;
    refs.widgetType.value = typeMeta.widgetType;
    refs.deviceMode.value = typeMeta.mode;
    refs.deviceProtocol.value = typeMeta.protocol;
    refs.deviceChannel.value = typeMeta.channel;
    refs.deviceUnit.value = typeMeta.unit;
    refs.deviceMin.value = String(typeMeta.min);
    refs.deviceMax.value = String(typeMeta.max);
    refs.deviceValue.value = String(typeMeta.value);
    refs.deviceHardwareId.value = `${typeMeta.id.toUpperCase()}-${Math.floor(Math.random() * 900 + 100)}`;
    refs.deviceTransport.value = advancedDefaults.connection.transport;
    refs.deviceEndpoint.value = advancedDefaults.connection.endpoint;
    refs.deviceStream.value = advancedDefaults.connection.stream;
    refs.devicePayloadPath.value = advancedDefaults.connection.payloadPath;
    refs.deviceAuthType.value = advancedDefaults.connection.authType;
    refs.deviceAuthToken.value = advancedDefaults.connection.authToken;
    refs.deviceUsername.value = advancedDefaults.connection.username;
    refs.devicePasswordKey.value = advancedDefaults.connection.passwordKey;
    refs.deviceUpdateInterval.value = String(advancedDefaults.connection.updateInterval);
    refs.deviceSensorModel.value = advancedDefaults.sensorConfig.model;
    refs.deviceDataPin.value = advancedDefaults.sensorConfig.dataPin;
    refs.deviceTriggerPin.value = advancedDefaults.sensorConfig.triggerPin;
    refs.deviceEchoPin.value = advancedDefaults.sensorConfig.echoPin;
    refs.deviceTankHeight.value = advancedDefaults.calibration.tankHeight ? String(advancedDefaults.calibration.tankHeight) : "";
    refs.deviceEmptyDistance.value = advancedDefaults.calibration.emptyDistance ? String(advancedDefaults.calibration.emptyDistance) : "";
    refs.deviceFullDistance.value = advancedDefaults.calibration.fullDistance ? String(advancedDefaults.calibration.fullDistance) : "";
    refs.deviceOffset.value = String(advancedDefaults.calibration.offset);
    refs.deviceIntegrationNote.value = advancedDefaults.integrationNote;
  }

  function showWorkspace() {
    clearAuthMessage();
    refs.lastActivity.textContent = "";
    renderWorkspace();
    refs.authView.classList.add("hidden");
    refs.workspace.classList.remove("hidden");
    startTelemetryPolling();
  }

  function showAuth() {
    stopTelemetryPolling();
    refs.workspace.classList.add("hidden");
    refs.authView.classList.remove("hidden");
  }

  function renderWorkspace() {
    const user = getCurrentUser();
    if (!user) {
      showAuth();
      return;
    }

    populateProfileForm(user);
    applySection(state.activeSection);

    refs.accountName.textContent = user.name;
    refs.accountEmail.textContent = user.email;
    refs.welcomeHeading.textContent = `${user.farmName} dashboard`;
    refs.farmNameHeading.textContent = user.farmName;
    refs.onlineCount.textContent = String(user.devices.filter((device) => device.connected).length);
    refs.modeStatus.textContent = getModeStatus(user);
    refs.simulationStatus.textContent = state.simulationTimer ? "Running" : "Paused";
    refs.simulationToggleButton.textContent = state.simulationTimer ? "Pause Simulator" : "Start Simulator";
    refs.simulationToggleButton.disabled = !user.devices.length;
    refs.resetDevicesButton.textContent = user.devices.length ? "Reload Sample Devices" : "Load Sample Devices";

    renderSummaryGrid(user.devices);
    renderDeviceGrid(user.devices);
    renderInsights(user.devices);
    renderRegistry(user.devices);

    if (!refs.lastActivity.textContent || refs.lastActivity.textContent === "Waiting for data") {
      refs.lastActivity.textContent = formatActivity(user.lastUpdatedAt);
    }
  }

  function populateProfileForm(user) {
    setFormValue(refs.profileForm, "name", user.name);
    setFormValue(refs.profileForm, "farmName", user.farmName);
    setFormValue(refs.profileForm, "location", user.location);
    setFormValue(refs.profileForm, "email", user.email);
  }

  function applyAuthView(viewName) {
    state.authView = AUTH_VIEWS.includes(viewName) ? viewName : "login";
    const showingLogin = state.authView === "login";
    refs.loginTab.classList.toggle("active", showingLogin);
    refs.signupTab.classList.toggle("active", !showingLogin);
    refs.loginForm.classList.toggle("hidden", !showingLogin);
    refs.signupForm.classList.toggle("hidden", showingLogin);
    clearAuthMessage();
  }

  function applySection(sectionName) {
    state.activeSection = SECTION_NAMES.includes(sectionName) ? sectionName : "dashboard";
    refs.navButtons.forEach((button) => {
      button.classList.toggle("active", button.dataset.sectionTarget === state.activeSection);
    });
    refs.sections.forEach((section) => {
      section.classList.toggle("hidden", section.dataset.section !== state.activeSection);
    });
  }

  function renderSummaryGrid(devices) {
    const cards = getSummaryCards(devices);

    refs.summaryGrid.innerHTML = cards
      .map(
        (card) => `
          <article class="summary-card" data-summary-key="${escapeHtml(card.key)}">
            <p class="eyebrow" data-role="kicker">${escapeHtml(card.kicker)}</p>
            <strong data-role="value">${escapeHtml(String(card.value))}</strong>
            <p data-role="text">${escapeHtml(card.text)}</p>
          </article>
        `
      )
      .join("");
  }

  function renderDeviceGrid(devices) {
    if (!devices.length) {
      refs.deviceGrid.innerHTML = '<div class="empty-state">No devices yet. Add one from Settings.</div>';
      return;
    }

    refs.deviceGrid.innerHTML = devices
      .map((device) => {
        const percent = getFillPercent(device);
        const outputLabels = getOutputLabels(device);
        const showGauge = device.widgetType === "gauge" || device.widgetType === "combo";
        const showIndicator = device.widgetType === "indicator";
        const showToggle = (device.widgetType === "toggle" || device.widgetType === "combo") && device.mode !== "sensor";
        const showRange = device.mode !== "actuator" || device.widgetType === "combo";
        const typeLabel = TYPE_LOOKUP[device.type] ? TYPE_LOOKUP[device.type].label : "Device";

        return `
          <article class="device-card" data-device-id="${escapeHtml(device.id)}">
            <div class="card-header">
              <div>
                <div class="type-pill">${escapeHtml(typeLabel)}</div>
                <h4>${escapeHtml(device.name)}</h4>
                <p class="device-meta">${escapeHtml(device.zone)} / ${escapeHtml(device.hardwareId)}</p>
              </div>
              <span class="status-pill ${device.connected ? "online" : "offline"}" data-role="status">
                ${device.connected ? "Online" : "Offline"}
              </span>
            </div>

            <div class="device-body">
              ${
                showGauge
                  ? `
                    <div class="gauge" data-role="gauge" style="--fill: ${(percent * 3.6).toFixed(1)};">
                      <div class="gauge-inner">
                        <strong data-role="primary-value">${escapeHtml(formatValue(device))}</strong>
                        <span>${escapeHtml(device.unit)}</span>
                      </div>
                    </div>
                  `
                  : ""
              }

              ${
                showIndicator
                  ? `
                    <div class="metric-line">
                      <span>Current reading</span>
                      <strong data-role="indicator-value">${escapeHtml(formatValue(device))} ${escapeHtml(device.unit)}</strong>
                    </div>
                    <div class="metric-bar">
                      <span data-role="indicator-fill" style="width: ${percent.toFixed(1)}%;"></span>
                    </div>
                  `
                  : ""
              }

              ${
                showRange
                  ? `
                    <label class="range-control">
                      <span>Adjust live value</span>
                      <input
                        type="range"
                        min="${escapeHtml(String(device.min))}"
                        max="${escapeHtml(String(device.max))}"
                        step="0.1"
                        value="${escapeHtml(String(device.value))}"
                        data-role="range"
                        data-action="set-value"
                        data-device-id="${escapeHtml(device.id)}"
                        ${device.connected ? "" : "disabled"}
                      >
                    </label>
                  `
                  : ""
              }

              ${
                showToggle
                  ? `
                    <div class="control-cluster">
                      <button
                        class="action-button ${!device.outputState ? "is-active" : ""}"
                        type="button"
                        data-action="set-output"
                        data-device-id="${escapeHtml(device.id)}"
                        data-value="false"
                        ${device.connected ? "" : "disabled"}
                      >
                        ${escapeHtml(outputLabels.off)}
                      </button>
                      <button
                        class="action-button alt ${device.outputState ? "is-active" : ""}"
                        type="button"
                        data-action="set-output"
                        data-device-id="${escapeHtml(device.id)}"
                        data-value="true"
                        ${device.connected ? "" : "disabled"}
                      >
                        ${escapeHtml(outputLabels.on)}
                      </button>
                    </div>
                  `
                  : ""
              }

              <p class="card-subline" data-role="subline">
                ${escapeHtml(device.protocol)} / ${escapeHtml(device.channel)} / ${escapeHtml(describeMode(device))}
              </p>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function renderInsights(devices) {
    const insights = buildInsights(devices);
    refs.insightList.innerHTML = insights
      .map(
        (item, index) => `
          <article class="insight-item ${item.tone === "ok" ? "" : escapeHtml(item.tone)}" data-insight-slot="${index}">
            <strong data-role="title">${escapeHtml(item.title)}</strong>
            <p data-role="body">${escapeHtml(item.body)}</p>
          </article>
        `
      )
      .join("");
  }

  function renderRegistry(devices) {
    if (!devices.length) {
      refs.deviceRegistry.innerHTML = '<div class="empty-state">No devices registered yet.</div>';
      return;
    }

    refs.deviceRegistry.innerHTML = devices
      .map((device) => {
        const outputLabels = getOutputLabels(device);
        return `
          <article class="registry-item" data-device-id="${escapeHtml(device.id)}">
            <div class="registry-header">
              <div>
                <div class="type-pill">${escapeHtml(TYPE_LOOKUP[device.type].label)}</div>
                <h4>${escapeHtml(device.name)}</h4>
                <p class="registry-meta">${escapeHtml(device.zone)} / ${escapeHtml(device.hardwareId)}</p>
              </div>
              <span class="status-pill ${device.connected ? "online" : "offline"}" data-role="status">
                ${device.connected ? "Online" : "Offline"}
              </span>
            </div>

            <div class="registry-grid">
              <label>
                Widget
                <select data-device-id="${escapeHtml(device.id)}" data-field="widgetType">
                  ${WIDGET_TYPES.map((option) => createOptionMarkup(option.value, option.label, device.widgetType)).join("")}
                </select>
              </label>
              <label>
                Mode
                <select data-device-id="${escapeHtml(device.id)}" data-field="mode">
                  ${["sensor", "actuator", "hybrid"].map((mode) => createOptionMarkup(mode, titleCase(mode), device.mode)).join("")}
                </select>
              </label>
              <label>
                Connection
                <select data-device-id="${escapeHtml(device.id)}" data-field="connected">
                  ${createOptionMarkup("true", "Online", String(device.connected))}
                  ${createOptionMarkup("false", "Offline", String(device.connected))}
                </select>
              </label>
              <label>
                Current value
                <input
                  type="number"
                  step="0.1"
                  min="${escapeHtml(String(device.min))}"
                  max="${escapeHtml(String(device.max))}"
                  value="${escapeHtml(String(roundValue(device.value)))}"
                  data-device-id="${escapeHtml(device.id)}"
                  data-field="value"
                >
              </label>
              <label>
                Output state
                <select data-device-id="${escapeHtml(device.id)}" data-field="outputState" ${device.mode === "sensor" ? "disabled" : ""}>
                  ${createOptionMarkup("false", outputLabels.off, String(device.outputState))}
                  ${createOptionMarkup("true", outputLabels.on, String(device.outputState))}
                </select>
              </label>
              <label>
                Range
                <input type="text" value="${escapeHtml(`${roundValue(device.min)} to ${roundValue(device.max)} ${device.unit}`)}" disabled>
              </label>
            </div>

            <div class="integration-panel">
              <div class="integration-chips">
                <span class="integration-chip">${escapeHtml(device.connection.transport)}</span>
                <span class="integration-chip">${escapeHtml(device.connection.stream)}</span>
                <span class="integration-chip">${escapeHtml(device.connection.payloadPath)}</span>
              </div>
              <p class="registry-meta">Endpoint: ${escapeHtml(getConnectionEndpoint(device))}</p>
              <p class="registry-meta">Auth: ${escapeHtml(getAuthSummary(device))} / Update every ${escapeHtml(String(device.connection.updateInterval))}s</p>
              <p class="registry-meta">Sensor: ${escapeHtml(getSensorSummary(device))}</p>
              <p class="registry-meta">Calibration: ${escapeHtml(getCalibrationSummary(device))}</p>
              <p class="registry-meta">Note: ${escapeHtml(device.integrationNote)}</p>
            </div>

            <div class="registry-actions">
              <button
                class="secondary-button alt"
                type="button"
                data-action="delete-device"
                data-device-id="${escapeHtml(device.id)}"
              >
                Remove
              </button>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function refreshLiveWorkspace(user) {
    refs.onlineCount.textContent = String(user.devices.filter((device) => device.connected).length);
    refs.modeStatus.textContent = getModeStatus(user);
    refs.simulationStatus.textContent = state.simulationTimer ? "Running" : "Paused";
    refs.simulationToggleButton.textContent = state.simulationTimer ? "Pause Simulator" : "Start Simulator";
    refs.simulationToggleButton.disabled = !user.devices.length;
    refs.resetDevicesButton.textContent = user.devices.length ? "Reload Sample Devices" : "Load Sample Devices";

    syncSummaryGrid(user.devices);
    syncDeviceGrid(user.devices);
    syncRegistry(user.devices);
    syncInsights(user.devices);
  }

  function getSummaryCards(devices) {
    const online = devices.filter((device) => device.connected).length;
    const activeOutputs = devices.filter((device) => device.mode !== "sensor" && device.outputState).length;
    const sensorDevices = devices.filter((device) => device.mode !== "actuator");
    const avgSensor = averageValue(sensorDevices);
    const alerts = buildInsights(devices).filter((item) => item.tone !== "ok").length;

    return [
      {
        key: "registry",
        kicker: "Registry",
        value: devices.length,
        text: "Devices connected to this farm profile."
      },
      {
        key: "connectivity",
        kicker: "Connectivity",
        value: online,
        text: `${Math.max(devices.length - online, 0)} offline right now.`
      },
      {
        key: "automation",
        kicker: "Automation",
        value: activeOutputs,
        text: "Actuators currently running or open."
      },
      {
        key: "sensor-avg",
        kicker: "Sensor Avg",
        value: sensorDevices.length ? `${avgSensor.toFixed(1)}%` : "--",
        text: sensorDevices.length
          ? `${alerts} active alert${alerts === 1 ? "" : "s"} in the workspace.`
          : "Add your first device to start monitoring."
      }
    ];
  }

  function syncSummaryGrid(devices) {
    const cards = getSummaryCards(devices);
    const renderedCards = Array.from(refs.summaryGrid.querySelectorAll("[data-summary-key]"));

    if (renderedCards.length !== cards.length) {
      renderSummaryGrid(devices);
      return;
    }

    const cardMap = new Map(renderedCards.map((card) => [card.dataset.summaryKey, card]));

    for (const card of cards) {
      const element = cardMap.get(card.key);
      if (!element) {
        renderSummaryGrid(devices);
        return;
      }

      const value = element.querySelector('[data-role="value"]');
      const text = element.querySelector('[data-role="text"]');

      if (value) {
        value.textContent = String(card.value);
      }
      if (text) {
        text.textContent = card.text;
      }
    }
  }

  function syncDeviceGrid(devices) {
    const renderedCards = Array.from(refs.deviceGrid.querySelectorAll(".device-card[data-device-id]"));

    if (!renderedCards.length || renderedCards.length !== devices.length) {
      renderDeviceGrid(devices);
      return;
    }

    const cardMap = new Map(renderedCards.map((card) => [card.dataset.deviceId, card]));

    for (const device of devices) {
      const card = cardMap.get(device.id);
      if (!card) {
        renderDeviceGrid(devices);
        return;
      }

      const percent = getFillPercent(device);
      const status = card.querySelector('[data-role="status"]');
      const gauge = card.querySelector('[data-role="gauge"]');
      const primaryValue = card.querySelector('[data-role="primary-value"]');
      const indicatorValue = card.querySelector('[data-role="indicator-value"]');
      const indicatorFill = card.querySelector('[data-role="indicator-fill"]');
      const range = card.querySelector('[data-role="range"]');
      const subline = card.querySelector('[data-role="subline"]');
      const offButton = card.querySelector('[data-action="set-output"][data-value="false"]');
      const onButton = card.querySelector('[data-action="set-output"][data-value="true"]');

      syncStatusPill(status, device.connected);

      if (gauge) {
        gauge.style.setProperty("--fill", (percent * 3.6).toFixed(1));
      }
      if (primaryValue) {
        primaryValue.textContent = formatValue(device);
      }
      if (indicatorValue) {
        indicatorValue.textContent = `${formatValue(device)} ${device.unit}`;
      }
      if (indicatorFill) {
        indicatorFill.style.width = `${percent.toFixed(1)}%`;
      }
      if (range && !shouldSkipLiveInputUpdate(range)) {
        range.value = String(device.value);
        range.disabled = !device.connected;
      }
      if (subline) {
        subline.textContent = `${device.protocol} / ${device.channel} / ${describeMode(device)}`;
      }
      if (offButton instanceof HTMLButtonElement && onButton instanceof HTMLButtonElement) {
        offButton.disabled = !device.connected;
        onButton.disabled = !device.connected;
        offButton.classList.toggle("is-active", !device.outputState);
        onButton.classList.toggle("is-active", device.outputState);
      }
    }
  }

  function syncRegistry(devices) {
    const renderedRows = Array.from(refs.deviceRegistry.querySelectorAll(".registry-item[data-device-id]"));
    if (!renderedRows.length || renderedRows.length !== devices.length) {
      renderRegistry(devices);
      return;
    }

    const rowMap = new Map(renderedRows.map((row) => [row.dataset.deviceId, row]));

    for (const device of devices) {
      const row = rowMap.get(device.id);
      if (!row) {
        renderRegistry(devices);
        return;
      }

      syncStatusPill(row.querySelector('[data-role="status"]'), device.connected);

      const connectedSelect = row.querySelector('[data-field="connected"]');
      const valueInput = row.querySelector('[data-field="value"]');
      const outputSelect = row.querySelector('[data-field="outputState"]');

      if (connectedSelect instanceof HTMLSelectElement && !shouldSkipLiveInputUpdate(connectedSelect)) {
        connectedSelect.value = String(device.connected);
      }
      if (valueInput instanceof HTMLInputElement && !shouldSkipLiveInputUpdate(valueInput)) {
        valueInput.value = String(roundValue(device.value));
      }
      if (outputSelect instanceof HTMLSelectElement && !shouldSkipLiveInputUpdate(outputSelect)) {
        outputSelect.value = String(device.outputState);
        outputSelect.disabled = device.mode === "sensor";
      }
    }
  }

  function syncInsights(devices) {
    const insights = buildInsights(devices);
    const renderedItems = Array.from(refs.insightList.querySelectorAll(".insight-item[data-insight-slot]"));

    if (renderedItems.length !== insights.length) {
      renderInsights(devices);
      return;
    }

    for (let index = 0; index < insights.length; index += 1) {
      const insight = insights[index];
      const item = renderedItems[index];
      if (!item) {
        renderInsights(devices);
        return;
      }

      item.classList.toggle("warning", insight.tone === "warning");
      item.classList.toggle("danger", insight.tone === "danger");

      const title = item.querySelector('[data-role="title"]');
      const body = item.querySelector('[data-role="body"]');

      if (title) {
        title.textContent = insight.title;
      }
      if (body) {
        body.textContent = insight.body;
      }
    }
  }

  function buildInsights(devices) {
    if (!devices.length) {
      return [
        {
          tone: "ok",
          title: "Dashboard ready",
          body: "No devices yet. Open Settings to add your first sensor or controller."
        }
      ];
    }

    const insights = [];
    const offline = devices.filter((device) => !device.connected);
    const lowTanks = devices.filter((device) => device.type === "tank" && getFillPercent(device) < 30);
    const dryBeds = devices.filter((device) => device.type === "soil" && getFillPercent(device) < 35);
    const phOutliers = devices.filter((device) => device.type === "ph" && (device.value < 5.5 || device.value > 7.5));
    const activeOutputs = devices.filter((device) => device.mode !== "sensor" && device.outputState);

    if (offline.length) {
      insights.push({
        tone: "danger",
        title: `${offline.length} device${offline.length === 1 ? "" : "s"} offline`,
        body: `${offline[0].name} needs attention before the next control cycle.`
      });
    }

    if (lowTanks.length) {
      insights.push({
        tone: "warning",
        title: "Tank reserve is falling",
        body: `${lowTanks[0].name} is below 30% capacity.`
      });
    }

    if (dryBeds.length) {
      insights.push({
        tone: "warning",
        title: "Soil moisture below target",
        body: `${dryBeds[0].name} suggests irrigation should be scheduled soon.`
      });
    }

    if (phOutliers.length) {
      insights.push({
        tone: "warning",
        title: "pH needs balancing",
        body: `${phOutliers[0].name} moved outside the preferred 5.5 to 7.5 range.`
      });
    }

    if (activeOutputs.length) {
      insights.push({
        tone: "ok",
        title: "Automation active",
        body: `${activeOutputs.length} actuator${activeOutputs.length === 1 ? "" : "s"} are currently engaged.`
      });
    }

    if (!insights.length) {
      insights.push({
        tone: "ok",
        title: "Field conditions stable",
        body: "No urgent alerts detected across the current device set."
      });
    }

    return insights.slice(0, 4);
  }

  function getModeStatus(user) {
    if (!user.devices.length) {
      return "No devices yet";
    }

    if (state.simulationTimer) {
      return "Live feed active";
    }

    const offlineCount = user.devices.filter((device) => !device.connected).length;
    if (offlineCount) {
      return "Check offline devices";
    }

    return "Automation ready";
  }

  function getFillPercent(device) {
    if (device.max <= device.min) {
      return 0;
    }

    return clamp(((device.value - device.min) / (device.max - device.min)) * 100, 0, 100);
  }

  function getOutputLabels(device) {
    if (device.type === "valve") {
      return { off: "Close", on: "Open" };
    }

    return { off: "Off", on: "On" };
  }

  function getConnectionEndpoint(device) {
    return device.connection.endpoint || "Local/default endpoint";
  }

  function getAuthSummary(device) {
    if (device.connection.authType === "token") {
      return device.connection.authToken ? "Token configured" : "Token mode";
    }

    if (device.connection.authType === "userpass") {
      return device.connection.username ? `User ${device.connection.username}` : "User/password mode";
    }

    return "No auth";
  }

  function getSensorSummary(device) {
    const parts = [];
    if (device.sensorConfig.model) {
      parts.push(device.sensorConfig.model);
    }
    if (device.sensorConfig.dataPin) {
      parts.push(`data ${device.sensorConfig.dataPin}`);
    }
    if (device.sensorConfig.triggerPin) {
      parts.push(`trig ${device.sensorConfig.triggerPin}`);
    }
    if (device.sensorConfig.echoPin) {
      parts.push(`echo ${device.sensorConfig.echoPin}`);
    }

    return parts.length ? parts.join(" / ") : "No sensor wiring saved";
  }

  function getCalibrationSummary(device) {
    const parts = [];
    if (device.calibration.tankHeight > 0) {
      parts.push(`tank ${roundValue(device.calibration.tankHeight)} cm`);
    }
    if (device.calibration.emptyDistance > 0) {
      parts.push(`empty ${roundValue(device.calibration.emptyDistance)}`);
    }
    if (device.calibration.fullDistance > 0) {
      parts.push(`full ${roundValue(device.calibration.fullDistance)}`);
    }
    if (device.calibration.offset !== 0) {
      parts.push(`offset ${roundValue(device.calibration.offset, 1)}`);
    }

    return parts.length ? parts.join(" / ") : "No calibration saved";
  }

  function describeMode(device) {
    if (device.mode === "sensor") {
      return "Sensor stream";
    }
    if (device.mode === "actuator") {
      return device.outputState ? "Actuator engaged" : "Actuator idle";
    }
    return device.outputState ? "Hybrid output enabled" : "Hybrid monitor mode";
  }

  function averageValue(devices) {
    if (!devices.length) {
      return 0;
    }

    const normalizedValues = devices.map((device) => getFillPercent(device));
    return normalizedValues.reduce((sum, value) => sum + value, 0) / normalizedValues.length;
  }

  function setCurrentUser(user) {
    const normalized = normalizeUser(user);
    if (!normalized) {
      state.users = [];
      state.currentUserId = "";
      return;
    }
    state.users = [normalized];
    state.currentUserId = normalized.id;
  }

  function getCurrentUser() {
    return state.users.find((user) => user.id === state.currentUserId) || null;
  }

  function findUserById(userId) {
    return state.users.find((user) => user.id === userId) || null;
  }

  function matchesLegacySeededDashboard(devices, sampleSignatures) {
    if (!Array.isArray(devices) || devices.length !== sampleSignatures.length) {
      return false;
    }

    const userSignatures = devices
      .map(getDeviceSignature)
      .sort();

    return userSignatures.every((signature, index) => signature === sampleSignatures[index]);
  }

  function getDeviceSignature(device) {
    return JSON.stringify({
      name: safeText(device.name, ""),
      zone: safeText(device.zone, ""),
      type: safeText(device.type, ""),
      widgetType: safeText(device.widgetType, ""),
      hardwareId: safeText(device.hardwareId, ""),
      protocol: safeText(device.protocol, ""),
      channel: safeText(device.channel, ""),
      mode: safeText(device.mode, ""),
      unit: safeText(device.unit, ""),
      min: toNumber(device.min, 0),
      max: toNumber(device.max, 0),
      value: toNumber(device.value, 0),
      connected: toBoolean(device.connected, false),
      outputState: toBoolean(device.outputState, false)
    });
  }

  function touchDevice(device) {
    device.updatedAt = new Date().toISOString();
    const user = getCurrentUser();
    if (user) {
      user.lastUpdatedAt = device.updatedAt;
    }
  }

  function syncStatusPill(element, isOnline) {
    if (!(element instanceof HTMLElement)) {
      return;
    }

    element.textContent = isOnline ? "Online" : "Offline";
    element.classList.toggle("online", isOnline);
    element.classList.toggle("offline", !isOnline);
  }

  function shouldSkipLiveInputUpdate(field) {
    return document.activeElement === field;
  }

  function syncDeviceModeState(device) {
    if (device.mode === "sensor") {
      device.outputState = false;
      return;
    }

    if (device.mode === "actuator") {
      device.value = device.outputState ? device.max : device.min;
      return;
    }

    if (device.value <= device.min) {
      device.outputState = false;
    }
  }

  function setAuthMessage(message, isError) {
    refs.authMessage.textContent = message;
    refs.authMessage.style.color = isError ? "#b04337" : "#2c8c55";
  }

  function clearAuthMessage() {
    refs.authMessage.textContent = "";
    refs.authMessage.style.color = "";
  }

  function setLastActivity(message) {
    refs.lastActivity.textContent = `${message} - ${formatTime(new Date())}`;
  }

  function formatActivity(isoString) {
    if (!isoString) {
      return "Waiting for data";
    }

    const date = new Date(isoString);
    return `Updated ${formatTime(date)}`;
  }

  function formatTime(date) {
    return new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit"
    }).format(date);
  }

  function formatValue(device) {
    if (device.unit === "pH") {
      return roundValue(device.value, 1);
    }
    return roundValue(device.value);
  }

  function roundValue(value, fractionDigits) {
    const digits = Number.isFinite(fractionDigits) ? fractionDigits : Math.abs(value) < 10 ? 1 : 0;
    return Number(value).toFixed(digits).replace(/\.0$/, "");
  }

  function createOptionMarkup(value, label, selectedValue) {
    const isSelected = String(value) === String(selectedValue);
    return `<option value="${escapeHtml(String(value))}" ${isSelected ? "selected" : ""}>${escapeHtml(label)}</option>`;
  }

  function createId(prefix) {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return `${prefix}-${window.crypto.randomUUID()}`;
    }

    return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
  }

  function hasMigrationRun(key) {
    try {
      return localStorage.getItem(key) === "done";
    } catch (error) {
      return false;
    }
  }

  function markMigrationRun(key) {
    try {
      localStorage.setItem(key, "done");
    } catch (error) {
      console.warn("SmartFarm could not save migration state.", error);
    }
  }

  function normalizeEmail(value) {
    return safeText(value, "").toLowerCase();
  }

  function setFormValue(form, fieldName, value) {
    const field = form.querySelector(`[name="${fieldName}"]`);
    if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) {
      field.value = value;
    }
  }

  function safeText(value, fallback) {
    const stringValue = typeof value === "string" ? value.trim() : "";
    return stringValue || fallback;
  }

  function toNumber(value, fallback) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  function toBoolean(value, fallback) {
    if (value === true || value === "true") {
      return true;
    }
    if (value === false || value === "false") {
      return false;
    }
    return fallback;
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function titleCase(value) {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  function slugify(value) {
    return safeText(value, "smartfarm")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
})();
