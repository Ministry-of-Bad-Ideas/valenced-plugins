(function (exports) {
  Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

  var BT_SCO = 7;
  var BT_A2DP = 8;
  var SUFFIX = " · A2DP";
  var DEFAULT_CTX = "DEFAULT";

  exports.default = plugin({
    start(ctx) {
      var cleanup = ctx.cleanup;
      var storage = ctx.jsonStorage;
      var logger = ctx.logger;
      var p = ctx.plugin;

      if (valenced.react.ReactNative.Platform.OS !== "android") {
        p.reportError("A2DP control only works on Android.");
        p.disable();
        return;
      }

      var native =
        valenced.modules.native.getNativeModule("NativeAudioManagerModule") ??
        valenced.modules.native.getNativeModule("RTNAudioManager");
      if (!native) {
        p.reportError("AudioManager module not found");
        p.disable();
        return;
      }

      var preferA2dp = storage.cache?.preferA2dp === true;
      var fakeActive = null;
      var voice = null;
      var store = null;

      var save = () => storage.set({ preferA2dp });
      var isFake = (d) => d != null && typeof d.deviceId === "number" && d.deviceId < 0;
      var makeFake = (d) => ({
        ...d,
        deviceType: BT_A2DP,
        deviceId: -Math.abs(d.deviceId ?? 0) - 1,
        deviceName: `${d.deviceName}${SUFFIX}`,
      });
      var refresh = () => {
        try {
          store?.emitChange?.();
        } catch (e) {
          logger.log("[a2dp] emitChange failed:", e);
        }
      };
      var setMute = (muted) => {
        try {
          voice?.setSelfMute?.(DEFAULT_CTX, muted, false);
        } catch (e) {
          logger.log("[a2dp] setSelfMute failed:", e);
        }
      };

      cleanup(
        valenced.modules.finders.getModules(
          valenced.modules.finders.filters.withProps(
            "setSelfMute",
            "setTemporarySelfMute",
            "setInputDevice",
            "setOutputDevice"
          ),
          (m) => {
            voice = m;
          }
        )
      );

      cleanup(
        valenced.modules.finders.getModules(
          valenced.modules.finders.filters.withProps(
            "getAudioDevices",
            "getActiveAudioDevice",
            "getRequestedActiveAudioDevice"
          ),
          (s) => {
            store = s;

            var lastIn = null;
            var lastOut = null;
            cleanup(
              valenced.patcher.instead(s, "getAudioDevices", (args, orig) => {
                var list = orig.apply(s, args);
                if (!Array.isArray(list)) return list;
                if (list === lastIn) return lastOut;
                var out = list.slice();
                for (var d of list) {
                  if (d?.simpleDeviceType === "BLUETOOTH_HEADSET" && d?.deviceType === BT_SCO && !isFake(d)) {
                    out.push(makeFake(d));
                  }
                }
                lastIn = list;
                lastOut = out;
                return out;
              })
            );

            cleanup(
              valenced.patcher.instead(s, "getActiveAudioDevice", (args, orig) => {
                if (!preferA2dp) return orig.apply(s, args);
                fakeActive ??= s.getAudioDevices()?.find?.(isFake) ?? null;
                return fakeActive ?? orig.apply(s, args);
              })
            );

            refresh();
          }
        )
      );

      cleanup(
        valenced.patcher.instead(native, "setActiveAudioDevice", (args, orig) => {
          var device = args[0];
          if (isFake(device)) {
            preferA2dp = true;
            fakeActive = device;
            save();
            setMute(true);
            refresh();
            return native.setCommunicationModeOn(false);
          }
          if (preferA2dp) {
            preferA2dp = false;
            fakeActive = null;
            save();
            refresh();
            native.setCommunicationModeOn(true);
          }
          return orig.apply(native, args);
        })
      );

      cleanup(
        valenced.patcher.instead(native, "setCommunicationModeOn", (args, orig) =>
          args[0] === true && preferA2dp ? orig.call(native, false) : orig.apply(native, args)
        )
      );
    },
  });

  return exports;
})({});
