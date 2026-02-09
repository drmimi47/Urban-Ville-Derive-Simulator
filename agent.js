import { segment } from "./flatten.mjs";

export default class Agent {
  constructor (x, y, angle, speed=2.0) {
    this.pos = new Victor(x, y);
    this.dir = (new Victor(1, 0)).rotateBy(angle);
    this.color = 255;

    this._speed = null;
    this._neighborlyDistance = null;
    this._avgDirStrength = null;
    this._avgPosStrength = null;
    this._repelStrength = null;
    this._repelDistance = null;

    this._feelerLength = 30;
    this._feelerSpread = Math.PI / 8;

    // cache these to save on compute
    this._leftFeeler = null;
    this._rightFeeler = null;
  }

  get globals () {
    return window.sim.globals;
  }

  get speed () {
    return this.globals.speed;
  }

  get neighborlyDistance () {
    return this.globals.neighborlyDistance;
  }

  get avgDirStrength () {
    return this.globals.avgDirStrength;
  }

  get avgPosStrength () {
    return this.globals.avgPosStrength;
  }

  get repelStrength () {
    return this.globals.repelStrength;
  }

  get repelDistance () {
    return this.globals.repelDistance;
  }

  get goalStrength () {
    return this.globals.goalStrength;
  }

  get feelerLength () {
    return this._feelerLength;
  }

  get feelerSpread () {
    return this._feelerSpread;
  }

  reset () {
    this._leftFeeler = null;
    this._rightFeeler = null;
  }

  draw (p) {
    p.strokeWeight(2.0);
    p.stroke(this.color);

    const r = new Victor(-10, -10);
    const left = this.dir.clone().normalize().rotate(Math.PI / 8).multiply(r);
    const right = this.dir.clone().normalize().rotate(-Math.PI / 8).multiply(r);

    p.line(this.pos.x, this.pos.y, this.pos.x + left.x, this.pos.y + left.y);
    p.line(this.pos.x, this.pos.y, this.pos.x + right.x, this.pos.y + right.y);

    this.drawFeelers(p);
  }

  drawFeelers (p) {
    const { leftFeeler, rightFeeler } = this.feelers;

    p.stroke(64);
    p.line(leftFeeler.ps.x, leftFeeler.ps.y, leftFeeler.pe.x, leftFeeler.pe.y);
    p.line(rightFeeler.ps.x, rightFeeler.ps.y, rightFeeler.pe.x, rightFeeler.pe.y);
  }

  get feelers () {
    if (this._leftFeeler) {
      return {
        leftFeeler: this._leftFeeler,
        rightFeeler: this._rightFeeler,
      };
    }

    const d = this.feelerLength;
    const spread = this.feelerSpread;

    const startPoint = this.pos.clone();
    const directionRay = this.dir.clone().multiply(new Victor(d, d));

    const leftEndPoint = directionRay.clone().rotate(spread).add(startPoint);
    const rightEndPoint = directionRay.clone().rotate(-spread).add(startPoint);

    this._leftFeeler = segment(startPoint.x, startPoint.y, leftEndPoint.x, leftEndPoint.y);
    this._rightFeeler = segment(startPoint.x, startPoint.y, rightEndPoint.x, rightEndPoint.y);

    return {
      leftFeeler: this._leftFeeler,
      rightFeeler: this._rightFeeler,
    };
  }

  move (p, neighbors, obstacles, goal) {
    this.reset();

    this.color = p.color(240);
    const { overlapping, tooClose, closeNeighbors } = this.getCloseNeighbors(neighbors, this.repelDistance, this.neighborlyDistance);

    const deltaDir = this.dir.clone();

    this.applyMoveTowardsAvgDirectionRule(closeNeighbors, deltaDir);
    this.applyMoveTowardsAvgPositionRule(closeNeighbors, deltaDir);
    this.applyMoveAwayFromCloseNeighbors(tooClose, deltaDir);

    this.applyTurnTorwardGoal(goal, deltaDir);
    this.applyAvoidObstacles(obstacles, deltaDir, p);

    this.dir.mix(deltaDir, 0.5);

    this.applyJitterToPreventConvergence(overlapping);

    const step = this.dir.clone().multiply(this.speed);
    this.pos.add(step);

    if (this.pos.x > p.width) { this.pos.x = 1; }
    if (this.pos.x < 0) { this.pos.x = p.width - 1; }
    if (this.pos.y > p.height) { this.pos.y = 1; }
    if (this.pos.y < 0) { this.pos.y = p.height - 1; }
  }

  applyMoveTowardsAvgDirectionRule (closeNeighbors, deltaDir) {
    if (closeNeighbors.length > 0) {
      // towards average direction of neighbors
      const avgDir = this.computeAverageDirection(closeNeighbors);
      deltaDir.mix(avgDir, this.avgDirStrength).normalize();
    }
  }

  applyMoveTowardsAvgPositionRule (closeNeighbors, deltaDir) {
    if (closeNeighbors.length > 0) {
      // towards average position of neighbors
      const avgPos = this.computeAveragePosition(closeNeighbors);
      const xy = avgPos.subtract(this.pos).normalize();
      deltaDir.mix(xy, this.avgPosStrength).normalize();
    }
  }

  applyMoveAwayFromCloseNeighbors (tooClose, deltaDir) {
    if (tooClose.length > 0) {
      // away from really close neighbors
      const avgPos2 = this.computeAveragePosition(tooClose);
      const xy = this.pos.clone().subtract(avgPos2).normalize();
      deltaDir.mix(xy, this.repelStrength).normalize();
    }
  }

  applyTurnTorwardGoal (goal, deltaDir) {
    if (goal) {
      const xy = goal.pos.clone().subtract(this.pos).normalize();
      deltaDir.mix(xy, this.goalStrength).normalize();
    }
  }

  applyAvoidObstacles (obstacles, deltaDir) {
    for (const obstacle of obstacles) {
      const intersect = obstacle.willIntersect(this);
      if (obstacle.containsPoint(this.pos.x, this.pos.y)) {
        window.sim.destroyAgent(this);
        window.sim.spawnAgent();
        return;
      }

      if (intersect) {
        this.color = '#ff0000';
        deltaDir.rotate(intersect * Math.PI / 8).normalize();
      }
    }
  }

  applyJitterToPreventConvergence (overlapping) {
    if (overlapping.length > 0) {
      // Sometimes neighbors get so close that they converge together, meaning
      // they end up having the same position and direction and never separate.
      // This is an attempt to separate them.
      const spread = 0.2;
      const jitterAngle = Math.random() - 0.5 ? -spread : spread;
      this.dir.rotate(jitterAngle);
      this.color = '#ffff00';
    }
  }

  getCloseNeighbors (neighbors, closeDistance1, closeDistance2) {
    const close0 = []; // really close, like less than 1 pixel.
    const close1 = [];
    const close2 = [];

    for (const agent of neighbors) {
      if (agent === this) { continue; }

      const d = agent.pos.distance(this.pos);
      if (d < 2) {
        close0.push(agent);
      } else if (d < closeDistance1) {
        close1.push(agent);
      } else if (d < closeDistance2) {
        close2.push(agent);
      }
    }

    return {
      overlapping: close0,
      tooClose: close1,
      closeNeighbors: close2
    };
  }

  computeAverageDirection (agents) {
    // Include this agent's direction to avoid converging to angle = 0.
    const sum = new Victor(0, 0);

    for (const agent of agents) {
      sum.add(agent.dir);
    }

    return sum.divide(new Victor(agents.length, agents.length));
  }

  computeAveragePosition (agents) {
    const sum = new Victor(0, 0);

    for (const agent of agents) {
      sum.add(agent.pos);
    }

    return sum.divide(new Victor(agents.length, agents.length));
  }
}
