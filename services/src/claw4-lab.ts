import { ControlPlane } from "./control-plane.ts";
import { ControlPlaneError } from "./errors.ts";

const DEFAULT_DH = "dh-claw4-lab";
const DEFAULT_ASSISTANT = { voiceId: "voice-lab" };

export interface EnsureLabDeviceBoundResult {
  created: boolean;
  /** True when an explicit digitalHumanId override forced ControlPlane.rebind (ctok rotates). */
  rebound: boolean;
  authorizationRef: string;
  bindingVersion: number;
  digitalHumanId: string;
}

/**
 * Lab bind for MetalioClaw4 LAN bring-up: claim → redeem → bind on a shared ControlPlane.
 * Not the production OpenBot grant path.
 *
 * Existing bind early-returns without changing digitalHumanId unless `options.digitalHumanId`
 * is explicitly set and differs from the current binding — then ControlPlane.rebind runs
 * (new aref / bindingVersion++ / ctok invalidate). Pass no digitalHumanId to keep the
 * existing bind untouched.
 */
export function ensureLabDeviceBound(
  plane: ControlPlane,
  deviceId: string,
  options: { digitalHumanId?: string; assistant?: { voiceId: string } } = {},
): EnsureLabDeviceBoundResult {
  const digitalHumanId = options.digitalHumanId ?? DEFAULT_DH;
  const assistant = options.assistant ?? DEFAULT_ASSISTANT;
  try {
    const credential = plane.issueConnectionCredential(deviceId);
    const current = plane.getBinding(deviceId);
    if (
      options.digitalHumanId !== undefined &&
      current !== undefined &&
      current.digitalHumanId !== options.digitalHumanId
    ) {
      const rebound = plane.rebind(deviceId, {
        digitalHumanId: options.digitalHumanId,
        assistant,
      });
      return {
        created: false,
        rebound: true,
        authorizationRef: rebound.authorizationRef,
        bindingVersion: rebound.bindingVersion,
        digitalHumanId: rebound.digitalHumanId,
      };
    }
    return {
      created: false,
      rebound: false,
      authorizationRef: credential.authorizationRef,
      bindingVersion: credential.bindingVersion,
      digitalHumanId: current?.digitalHumanId ?? digitalHumanId,
    };
  } catch (error) {
    if (!(error instanceof ControlPlaneError)) {
      throw error;
    }
  }
  const ticket = plane.issueClaim(deviceId);
  plane.redeemClaim(deviceId, ticket.code);
  const binding = plane.bind({ deviceId, digitalHumanId, assistant });
  return {
    created: true,
    rebound: false,
    authorizationRef: binding.authorizationRef,
    bindingVersion: binding.bindingVersion,
    digitalHumanId: binding.digitalHumanId,
  };
}
