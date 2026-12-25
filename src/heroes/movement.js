export function travelAngles(velocity) {
  const horizontal = Math.hypot(velocity.x, velocity.z);
  if (Math.hypot(horizontal, velocity.y) < 1e-3) return null;
  return {
    yaw: horizontal > 1e-3 ? Math.atan2(velocity.x, velocity.z) : null,
    pitch: Math.atan2(velocity.y, Math.max(horizontal, 1e-3)),
  };
}
