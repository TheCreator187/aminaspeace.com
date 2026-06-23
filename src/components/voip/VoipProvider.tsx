import { Call, Device } from "@twilio/voice-sdk";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { fetchVoipPstnConfig, type VoipPstnConfig } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { resumeCallAudio } from "../../lib/voip/audioUnlock";
import { destroyTwilioDevice, ensureTwilioDevice, getTwilioDevice, isTwilioDeviceReady, setTwilioUnregisteredHandler } from "../../lib/voip/twilioSession";
import type { VoipDialTarget } from "../../lib/voip/types";
import { VoipDialer } from "./VoipDialer";

type VoipContextValue = {
  openDialer: (target?: VoipDialTarget) => void;
  closeDialer: () => void;
  dialerOpen: boolean;
  pstn: VoipPstnConfig | null;
  pstnReady: boolean;
  pstnConnecting: boolean;
  pstnError: string | null;
  connectPhoneLine: () => Promise<Device | null>;
  phoneNumber: string | null;
  device: Device | null;
  activeCall: Call | null;
  incomingCall: Call | null;
  acceptIncoming: () => void;
  rejectIncoming: () => void;
  setActiveCall: (call: Call | null) => void;
  clearIncoming: () => void;
};

const VoipContext = createContext<VoipContextValue | null>(null);

export function useVoip() {
  const ctx = useContext(VoipContext);
  if (!ctx) throw new Error("useVoip requires VoipProvider");
  return ctx;
}

export function VoipProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<VoipDialTarget>({});
  const [pstn, setPstn] = useState<VoipPstnConfig | null>(null);
  const [pstnReady, setPstnReady] = useState(false);
  const [pstnConnecting, setPstnConnecting] = useState(false);
  const [pstnError, setPstnError] = useState<string | null>(null);
  const [phoneNumber, setPhoneNumber] = useState<string | null>(null);
  const [device, setDevice] = useState<Device | null>(null);
  const [activeCall, setActiveCall] = useState<Call | null>(null);
  const [incomingCall, setIncomingCall] = useState<Call | null>(null);
  const pstnEnabledRef = useRef(false);
  const userRef = useRef<string | null>(null);

  const handleIncoming = useCallback((call: Call) => {
    setIncomingCall(call);
    setOpen(true);
  }, []);

  const syncDeviceState = useCallback((tw: Device | null, lineNumber: string | null) => {
    setDevice(tw);
    setPhoneNumber(lineNumber);
    setPstnReady(!!tw && tw.state === Device.State.Registered);
  }, []);

  const connectPhoneLine = useCallback(async (): Promise<Device | null> => {
    if (!userRef.current || !pstnEnabledRef.current) return null;
    if (isTwilioDeviceReady()) {
      const tw = getTwilioDevice();
      syncDeviceState(tw, pstn?.phone_number ?? phoneNumber);
      return tw;
    }

    setPstnConnecting(true);
    setPstnError(null);
    try {
      const tw = await ensureTwilioDevice(handleIncoming);
      syncDeviceState(tw, pstn?.phone_number ?? null);
      return tw;
    } catch (e) {
      syncDeviceState(null, null);
      setPstnError(e instanceof Error ? e.message : "Could not connect phone line");
      return null;
    } finally {
      setPstnConnecting(false);
    }
  }, [handleIncoming, pstn?.phone_number, phoneNumber, syncDeviceState]);

  const openDialer = useCallback(
    (next?: VoipDialTarget) => {
      setTarget(next ?? {});
      setOpen(true);
      if (pstnEnabledRef.current) void connectPhoneLine();
    },
    [connectPhoneLine],
  );

  const closeDialer = useCallback(() => {
    setOpen(false);
    setTarget({});
  }, []);

  const acceptIncoming = useCallback(async () => {
    if (!incomingCall) return;
    await resumeCallAudio();
    incomingCall.accept();
    setActiveCall(incomingCall);
    setIncomingCall(null);
    setOpen(true);
  }, [incomingCall]);

  const rejectIncoming = useCallback(() => {
    incomingCall?.reject();
    setIncomingCall(null);
  }, [incomingCall]);

  const clearIncoming = useCallback(() => setIncomingCall(null), []);

  useEffect(() => {
    setTwilioUnregisteredHandler(() => {
      syncDeviceState(null, pstn?.phone_number ?? null);
      setPstnError("Phone line disconnected — click Enable to reconnect");
    });
    return () => setTwilioUnregisteredHandler(null);
  }, [syncDeviceState, pstn?.phone_number]);

  useEffect(() => {
    userRef.current = user;
    if (!user) {
      setPstn(null);
      pstnEnabledRef.current = false;
      destroyTwilioDevice();
      syncDeviceState(null, null);
      return;
    }

    fetchVoipPstnConfig()
      .then((cfg) => {
        setPstn(cfg);
        pstnEnabledRef.current = cfg.enabled;
        setPhoneNumber(cfg.phone_number);
        if (!cfg.enabled) {
          destroyTwilioDevice();
          syncDeviceState(null, null);
        } else if (isTwilioDeviceReady()) {
          syncDeviceState(getTwilioDevice(), cfg.phone_number);
        }
      })
      .catch(() => {
        const disabled = { enabled: false, phone_number: null, inbound_enabled: false };
        setPstn(disabled);
        pstnEnabledRef.current = false;
        destroyTwilioDevice();
        syncDeviceState(null, null);
      });
  }, [user, syncDeviceState]);

  const value = useMemo(
    () => ({
      openDialer,
      closeDialer,
      dialerOpen: open,
      pstn,
      pstnReady,
      pstnConnecting,
      pstnError,
      connectPhoneLine,
      phoneNumber,
      device,
      activeCall,
      incomingCall,
      acceptIncoming,
      rejectIncoming,
      setActiveCall,
      clearIncoming,
    }),
    [
      openDialer,
      closeDialer,
      open,
      pstn,
      pstnReady,
      pstnConnecting,
      pstnError,
      connectPhoneLine,
      phoneNumber,
      device,
      activeCall,
      incomingCall,
      acceptIncoming,
      rejectIncoming,
      clearIncoming,
    ],
  );

  return (
    <VoipContext.Provider value={value}>
      {children}
      {pstn?.enabled && !pstnReady && !pstnConnecting && !open && (
        <button type="button" className="voip-enable-banner" onClick={() => void connectPhoneLine()}>
          Enable phone line for calls
        </button>
      )}
      {incomingCall && (
        <div className="voip-incoming-banner" role="alert">
          <p className="voip-incoming-title">Incoming call</p>
          <p className="voip-incoming-from">{incomingCall.parameters.From ?? "Unknown"}</p>
          <div className="voip-incoming-actions">
            <button type="button" className="voip-incoming-accept" onClick={() => void acceptIncoming()}>
              Answer
            </button>
            <button type="button" className="voip-incoming-decline" onClick={rejectIncoming}>
              Decline
            </button>
          </div>
        </div>
      )}
      {open && <VoipDialer target={target} onClose={closeDialer} />}
    </VoipContext.Provider>
  );
}
