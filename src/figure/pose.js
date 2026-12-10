// @ts-check
// Where each part is: taken apart, moved by the page, by its handle, its motions and joints, and the spin; and the
// motions played and the taking apart tweened. Owns handles_, poseVersion_, playing_, offsetOf_, baseMatrix_,
// modelMatrix_, setMotion_, playMotion_, stopMotion_, explodeNow_ and tweenExplode_; reads built_, state_, motions_,
// spec_, animations_ and controls_, and calls markDirty_ and kick_.
import { D2R, M, add, mulv } from '../math.js';
import * as HD from '../handles.js';
import { tracksOf, motionMatrix, startOf } from '../motion.js';
import { jointsOf, jointOf, solve as solveJoints } from '../joints.js';
import { clock } from '../clock.js';
import LK3D from '../namespace.js';

/** @param {import('./context').Ctx} c */
export function makePose(c) {
  // handles: parts the reader moves directly (and the parts each one carries with it), each kept as a grip
  const handles = (c.handles_ = []);
  for (const part of c.built_.parts)
    if (part.handle) {
      const handle = part.handle,
        parts = [
          part,
          ...c.built_.parts.filter(
            (other) =>
              other !== part && (handle.moves || []).some((moved) => moved === other.id || moved === other.group),
          ),
        ];
      const grip = {
        part,
        handle,
        value: HD.hold(handle, handle.value ?? (handle.plane ? [0, 0] : 0)), // (a first value outside the range: at its end from the start, not on the first drag)
        parts,
        path: handle.along ? HD.measure(handle.along.path, handle.along.closed) : null,
        inputs: null,
        round: !!handle.turn && handle.min == null && handle.max == null, // (a turn with no stops, a rotor: it goes round and round)
      };
      handles.push(grip);
      for (const carried of parts) carried.handleOf = grip;
    }
  // motions: what moves each part, and where each motion starts
  for (const motion of c.motions_) c.state_.motion[motion.id] = startOf(motion);
  for (const part of c.built_.parts) {
    part.tracks = tracksOf(c.motions_, part);
    part.fades = part.tracks.some((entry) => entry.track.fade); // (a fade track: its alpha read each frame, loop.js)
  }
  // joints (joints.js): parts posed by how they are joined; their matrices worked out once for each set of values:
  // again only when a motion's or a joint's value changed (poseVersion_, counted up where they are set)
  const joints = jointsOf(c.spec_);
  for (const part of c.built_.parts) part.joint = jointOf(joints, part);
  c.poseVersion_ = 0;
  let posedVersion = -1,
    /** @type {ReturnType<typeof solveJoints> | null} */
    pose = null;
  const jointMatrix = (part) => {
    if (!pose || posedVersion !== c.poseVersion_) {
      pose = solveJoints(joints, c.motions_, c.state_.motion, c.state_.joints);
      posedVersion = c.poseVersion_;
    }
    return pose.matrix.get(part.joint.id);
  };
  // a bending part, bent by the bend add-on for the pose now (it does nothing while the pose's version is the same)
  c.bendNow_ = (part) => {
    jointMatrix(part);
    LK3D.bend.pose(part, joints, /** @type {any} */ (pose).value, c.state_, c.poseVersion_, c.lent_);
  };

  // where taking apart and the page's offset put a part (a move), and its frame there: T(explode + by), then the page's
  // turn about its center (a point of the part at rest)
  c.offsetOf_ = (part) => add(mulv(part.explode, c.state_.explode), part.offset);
  c.baseMatrix_ = (part) => {
    const shift = M.trans(c.offsetOf_(part)),
      turn = part.turn;
    return turn
      ? M.mul(
          shift,
          M.mul(M.trans(turn.center), M.mul(HD.rotAxis(turn.axis, turn.angle * D2R), M.trans(mulv(turn.center, -1)))),
        )
      : shift;
  };
  // the eight corners of a part's box where its move puts them (taken apart, shifted, turned by the page; not its
  // motions, joints, handle or spin, which boxes leave out)
  c.cornersOf_ = (part) => {
    const offset = c.offsetOf_(part),
      turned = part.turn && c.baseMatrix_(part);
    return [0, 1, 2, 3, 4, 5, 6, 7].map((corner) => {
      const point = [0, 1, 2].map((axis) => ((corner >> axis) & 1 ? part.max : part.min)[axis]);
      return turned ? M.pt(turned, point) : add(point, offset);
    });
  };
  c.modelMatrix_ = (part) => {
    let m = c.baseMatrix_(part);
    if (part.tracks.length) m = M.mul(m, motionMatrix(part.tracks, c.state_.motion));
    if (part.joint) m = M.mul(m, jointMatrix(part));
    if (part.handleOf) m = M.mul(m, HD.matrix(part.handleOf.handle, part.handleOf.value, part.handleOf.path));
    if (part.spin) {
      const angle = c.state_.spin * D2R * (part.spin.ratio ?? 1),
        center = part.spin.center || [0, 0, 0];
      const rotation = part.spin.axis === 'y' ? M.rotY(angle) : part.spin.axis === 'z' ? M.rotZ(angle) : M.rotX(angle);
      m = M.mul(m, M.mul(M.trans(center), M.mul(rotation, M.trans(mulv(center, -1)))));
    }
    return m;
  };

  // ---- taking apart, tweened, or set at once by the page (its own value wins over a running tween)
  /** @type {((now: number) => boolean) | null} */
  let explodeTween = null;
  const setExplode = (amount) => {
    c.state_.explode = Math.max(0, Math.min(1, amount));
    if (c.controls_.explode) c.controls_.explode(c.state_.explode);
  };
  // (c.rule_: the story add-on's rules for sequences, story.js; taken apart, every sequence goes to its start)
  c.explodeNow_ = (amount) => {
    if (explodeTween) c.animations_.delete(explodeTween);
    explodeTween = null;
    c.towards_.explode = null;
    if (amount > 0) c.rule_?.(null, 0);
    setExplode(amount);
  };
  c.tweenExplode_ = (to, ms = 900) => {
    const from = c.state_.explode,
      start = clock.now();
    if (to > 0) c.rule_?.(null, 300);
    if (LK3D.reduce) ms = 1;
    const tween = (now) => {
      const progress = Math.max(0, Math.min(1, (now - start) / ms)),
        eased = progress < 0.5 ? 4 * progress * progress * progress : 1 - Math.pow(-2 * progress + 2, 3) / 2;
      setExplode(progress >= 1 ? to : from + (to - from) * eased); // (exactly there at the end: no change left over)
      c.markDirty_();
      if (progress >= 1) {
        c.animations_.delete(tween);
        explodeTween = null;
        c.towards_.explode = null;
        return false;
      }
      return true;
    };
    if (explodeTween) c.animations_.delete(explodeTween);
    explodeTween = tween;
    c.towards_.explode = Math.max(0, Math.min(1, to)); // (where it is going: what state() says while it glides)
    c.animations_.add(tween);
    c.kick_();
  };

  // ---- motions (motion.js): a value set by the page or the reader, or played: on along its range at its speed (a
  // second a range by default), round again if it loops, else to its end and back the next time it is played
  const playing = (c.playing_ = new Map()); // a motion's id → its step in the frame loop
  c.setMotion_ = (motion, value) => {
    if (c.rule_?.(motion, value)) return; // (a sequence's rules: story.js)
    const [low, high] = motion.range;
    c.state_.motion[motion.id] = motion.loop
      ? low + ((((value - low) % (high - low)) + (high - low)) % (high - low))
      : Math.max(low, Math.min(high, value));
    c.poseVersion_++;
    if (c.controls_.motion) c.controls_.motion(motion.id);
    c.kick_();
  };
  c.stopMotion_ = (motion) => {
    c.animations_.delete(playing.get(motion.id));
    playing.delete(motion.id);
    glides.delete(motion.id);
    c.stopped_?.(motion); // (a sequence's paced play ends: story.js)
    if (c.controls_.motion) c.controls_.motion(motion.id);
  };
  // a motion glided to a value over 300 ms of the clock's time, after a wait (ms); at once when motion is reduced: a
  // motion of a group put back as another plays, a clip back to its start
  const glides = new Map(),
    glide = (motion, to, wait = 0) => {
      const from = c.state_.motion[motion.id],
        start = clock.now() + wait;
      const step = (now) => {
        if (glides.get(motion.id) !== step) return false;
        const f = Math.max(0, Math.min(1, (now - start) / (LK3D.reduce ? 1e-9 : 300)));
        if (f > 0) c.setMotion_(motion, from + (to - from) * f);
        return f < 1 || !glides.delete(motion.id);
      };
      glides.set(motion.id, step);
      // (a wait is a timer for the clock's time left, not frames drawn: the glide begins when the clock reaches it)
      const begin = () =>
        glides.get(motion.id) === step &&
        (clock.now() >= start - 1
          ? (c.animations_.add(step), c.kick_())
          : setTimeout(begin, clock.speed ? (start - clock.now()) / clock.speed + 1 : 250));
      begin();
    };
  c.playMotion_ = (motion) => {
    c.stopMotion_(motion);
    if (c.rule_?.(motion)) return; // (a sequence: played paced, stage by stage, by the story add-on)
    // (motions of a group are alternatives: the others stop, and glide to their start, a loop to its nearer end)
    for (const other of c.motions_)
      if (motion.group && other !== motion && other.group === motion.group) {
        const [a, b] = other.range,
          v = c.state_.motion[other.id];
        c.stopMotion_(other);
        glide(other, other.loop ? (v - a < b - v ? a : b) : startOf(other));
      }
    const [low, high] = motion.range,
      back = !motion.loop && c.state_.motion[motion.id] >= high; // (at its end: played back to the start)
    // (a clip, then: 'start', played once: back to its start; with motion reduced, held at its end for its time, 1 s at least)
    const clip = () =>
      motion.then &&
      !back &&
      glide(
        motion,
        startOf(motion),
        LK3D.reduce ? Math.max(1000, (1000 * (high - low)) / (motion.speed ?? high - low)) : 0,
      );
    if (LK3D.reduce) return motion.loop || (c.setMotion_(motion, back ? low : high), clip()); // (no movement: straight to where it goes)
    let last = clock.now();
    const step = (now) => {
      // (the whole of a step of the clock stopped by hand; while it runs, at most 50 ms: not a leap after a hidden tab)
      const dt = Math.max(0, Math.min(clock.speed ? 0.05 : 1e9, (now - last) / 1000)),
        value = c.state_.motion[motion.id] + (back ? -1 : 1) * (motion.speed ?? high - low) * dt * c.state_.timeScale;
      last = now;
      c.setMotion_(motion, value);
      if (!motion.loop && (back ? value <= low : value >= high)) return (c.stopMotion_(motion), clip(), false);
      return true;
    };
    playing.set(motion.id, step);
    c.animations_.add(step);
    if (c.controls_.motion) c.controls_.motion(motion.id);
    c.kick_();
  };
}
