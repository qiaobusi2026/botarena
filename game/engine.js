// BotArena engine — deterministic sealed-bid delivery-order duels.
// Works in browser (window.BotArena) and Node (module.exports) for tests.
(function (global) {
  'use strict';

  // Seeded PRNG (mulberry32): same seed => same stream, everywhere.
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashString(str) {
    // FNV-1a 32-bit, hex. Short stable fingerprint of a duel log.
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return ('0000000' + (h >>> 0).toString(16)).slice(-8);
  }

  var ORDERS_PER_DUEL = 30;
  var START_CAPACITY = 24;
  var COST_PER_UNIT = 3;

  // 30 orders: size 1..5, ceiling 8..28 (always above cost so a valid bid exists).
  function makeOrders(seed) {
    var rnd = mulberry32(seed);
    var orders = [];
    for (var i = 0; i < ORDERS_PER_DUEL; i++) {
      var size = 1 + Math.floor(rnd() * 5);
      var minCeil = size * COST_PER_UNIT + 2;
      var ceiling = Math.min(28, minCeil + Math.floor(rnd() * (28 - minCeil + 1)));
      if (ceiling < 8) ceiling = 8;
      orders.push({ index: i, size: size, ceiling: ceiling });
    }
    return orders;
  }

  function validBid(bid, order, capacityLeft) {
    return Number.isInteger(bid) &&
      bid > order.size * COST_PER_UNIT &&
      bid <= order.ceiling &&
      capacityLeft >= order.size;
  }

  // One leg: botSeat0 has seat priority on ties. Returns per-order log + totals.
  function playLeg(orders, botSeat0, botSeat1, seed, legIndex) {
    var bots = [botSeat0, botSeat1];
    var capacity = [START_CAPACITY, START_CAPACITY];
    var score = [0, 0];
    var log = [];
    for (var i = 0; i < orders.length; i++) {
      var order = orders[i];
      var bids = [null, null];
      for (var s = 0; s < 2; s++) {
        var state = {
          order: { index: order.index, size: order.size, ceiling: order.ceiling },
          ordersLeft: orders.length - i,
          capacityLeft: capacity[s],
          opponentCapacityLeft: capacity[1 - s],
          myScore: score[s],
          opponentScore: score[1 - s],
          costPerUnit: COST_PER_UNIT,
          seed: seed,
          leg: legIndex,
          seat: s,
          history: log.slice()
        };
        var raw = bots[s].bid(state);
        bids[s] = validBid(raw, order, capacity[s]) ? raw : null;
      }
      var winner = -1;
      if (bids[0] !== null && bids[1] !== null) winner = bids[0] <= bids[1] ? 0 : 1; // seat 0 wins ties
      else if (bids[0] !== null) winner = 0;
      else if (bids[1] !== null) winner = 1;
      var profit = 0;
      var reason;
      if (winner === -1) {
        reason = 'Both bots passed or bid invalid — order unfilled.';
      } else {
        profit = bids[winner] - order.size * COST_PER_UNIT;
        capacity[winner] -= order.size;
        score[winner] += profit;
        if (bids[0] !== null && bids[1] !== null) {
          reason = bids[0] === bids[1]
            ? 'Equal bids — seat priority gives it to ' + bots[0].name + '.'
            : bots[winner].name + ' bid lower (' + bids[winner] + ' vs ' + bids[1 - winner] + ').';
        } else {
          reason = bots[1 - winner].name + ' passed; ' + bots[winner].name + ' takes it uncontested.';
        }
      }
      log.push({
        leg: legIndex, index: order.index, size: order.size, ceiling: order.ceiling,
        bids: bids.slice(), winner: winner, profit: profit, reason: reason,
        capacityAfter: capacity.slice(), scoreAfter: score.slice()
      });
    }
    return { log: log, score: score, capacityLeft: capacity };
  }

  // A duel = same order sequence twice, seats swapped. Totals decide.
  function playDuel(seed, botA, botB) {
    var orders = makeOrders(seed);
    var leg1 = playLeg(orders, botA, botB, seed, 0); // A seat0
    var leg2 = playLeg(orders, botB, botA, seed, 1); // B seat0
    var totalA = leg1.score[0] + leg2.score[1];
    var totalB = leg1.score[1] + leg2.score[0];
    var duel = {
      seed: seed, botA: botA.name, botB: botB.name, orders: orders,
      legs: [leg1, leg2], totalA: totalA, totalB: totalB,
      winner: totalA > totalB ? botA.name : totalB > totalA ? botB.name : 'draw'
    };
    duel.hash = hashString(JSON.stringify({
      seed: seed, a: botA.name, b: botB.name,
      legs: duel.legs.map(function (l) {
        return l.log.map(function (e) { return [e.size, e.ceiling, e.bids, e.winner]; });
      }),
      totals: [totalA, totalB]
    }));
    return duel;
  }

  // ---- Built-in bots (deterministic) ----
  function clampBid(state, target) {
    var cost = state.order.size * state.costPerUnit;
    if (state.capacityLeft < state.order.size) return null;
    var bid = Math.max(cost + 1, Math.min(state.order.ceiling, Math.round(target)));
    return bid > cost && bid <= state.order.ceiling ? bid : null;
  }

  var BOTS = [
    {
      name: 'Sprint', version: 'v1',
      blurb: 'Bids just above cost to win volume; burns capacity early.',
      bid: function (s) { return clampBid(s, s.order.size * s.costPerUnit + 1); }
    },
    {
      name: 'Marge', version: 'v1',
      blurb: 'Bids for margin: only plays when the ceiling leaves real profit.',
      bid: function (s) {
        var cost = s.order.size * s.costPerUnit;
        if (s.order.ceiling - cost < 6) return null;
        return clampBid(s, cost + (s.order.ceiling - cost) * 0.55);
      }
    },
    {
      name: 'Taktik', version: 'v1',
      blurb: 'Adapts to remaining capacity and orders left; prices scarcity.',
      bid: function (s) {
        var cost = s.order.size * s.costPerUnit;
        var scarcity = s.capacityLeft / Math.max(1, s.ordersLeft); // units per order left
        var marginShare = scarcity > 1.2 ? 0.25 : scarcity > 0.7 ? 0.45 : 0.7;
        if (s.ordersLeft <= 3 && s.capacityLeft >= s.order.size) marginShare = 0.15; // spend it or lose it
        return clampBid(s, cost + (s.order.ceiling - cost) * marginShare);
      }
    },
    {
      name: 'Taktik', version: 'v2',
      blurb: 'Taktik v2: also reads opponent capacity; undercuts when rival is capacity-poor.',
      bid: function (s) {
        var cost = s.order.size * s.costPerUnit;
        var scarcity = s.capacityLeft / Math.max(1, s.ordersLeft);
        var marginShare = scarcity > 1.2 ? 0.22 : scarcity > 0.7 ? 0.4 : 0.65;
        if (s.opponentCapacityLeft < s.order.size) marginShare = 0.85; // uncontested: charge near ceiling
        if (s.ordersLeft <= 3 && s.capacityLeft >= s.order.size) marginShare = 0.12;
        return clampBid(s, cost + (s.order.ceiling - cost) * marginShare);
      }
    },
    {
      name: 'Zufall-fix', version: 'v1',
      blurb: 'Seeded pseudo-random bids — same seed, same bids, every time.',
      bid: function (s) {
        var rnd = mulberry32((s.seed ^ (s.leg * 100003) ^ (s.order.index * 9176) ^ (s.seat * 131)) >>> 0);
        var cost = s.order.size * s.costPerUnit;
        if (rnd() < 0.15) return null;
        return clampBid(s, cost + 1 + rnd() * (s.order.ceiling - cost - 1));
      }
    },
    {
      name: 'Sniper', version: 'v1',
      blurb: 'Passes small orders, strikes only on big ceilings.',
      bid: function (s) {
        var cost = s.order.size * s.costPerUnit;
        if (s.order.ceiling < 20) return null;
        return clampBid(s, cost + (s.order.ceiling - cost) * 0.35);
      }
    }
  ];

  function botByKey(key) {
    for (var i = 0; i < BOTS.length; i++) {
      if (BOTS[i].name + ' ' + BOTS[i].version === key) return BOTS[i];
    }
    return null;
  }

  // Round-robin: each pair, both seat orders (playDuel already swaps seats per leg;
  // here we also swap who is A). League points 3/1/0.
  function leaderboard(seeds) {
    var table = {};
    BOTS.forEach(function (b) {
      table[b.name + ' ' + b.version] = { bot: b.name + ' ' + b.version, w: 0, d: 0, l: 0, points: 0, scoreSum: 0, games: 0 };
    });
    for (var i = 0; i < BOTS.length; i++) {
      for (var j = 0; j < BOTS.length; j++) {
        if (i === j) continue;
        seeds.forEach(function (seed) {
          var duel = playDuel(seed, BOTS[i], BOTS[j]);
          var a = table[BOTS[i].name + ' ' + BOTS[i].version];
          a.games++; a.scoreSum += duel.totalA;
          if (duel.totalA > duel.totalB) { a.w++; a.points += 3; }
          else if (duel.totalA === duel.totalB) { a.d++; a.points += 1; }
          else a.l++;
        });
      }
    }
    return Object.keys(table).map(function (k) {
      var r = table[k];
      r.avgScore = r.games ? +(r.scoreSum / r.games).toFixed(1) : 0;
      return r;
    }).sort(function (x, y) { return y.points - x.points || y.avgScore - x.avgScore; });
  }

  // Version comparison: X vs Y against same opponents, same seeds.
  function compareVersions(botX, botY, opponents, seeds) {
    var rows = [], changed = [];
    var totX = 0, totY = 0;
    opponents.forEach(function (opp) {
      seeds.forEach(function (seed) {
        var dx = playDuel(seed, botX, opp);
        var dy = playDuel(seed, botY, opp);
        totX += dx.totalA; totY += dy.totalA;
        rows.push({ opponent: opp.name + ' ' + opp.version, seed: seed, scoreX: dx.totalA, scoreY: dy.totalA, oppVsX: dx.totalB, oppVsY: dy.totalB });
        for (var leg = 0; leg < 2; leg++) {
          for (var k = 0; k < ORDERS_PER_DUEL; k++) {
            var ex = dx.legs[leg].log[k], ey = dy.legs[leg].log[k];
            // seat of X/Y: leg0 seat0, leg1 seat1
            var seat = leg === 0 ? 0 : 1;
            if (ex.winner !== ey.winner || ex.bids[seat] !== ey.bids[seat]) {
              changed.push({
                opponent: opp.name + ' ' + opp.version, seed: seed, leg: leg + 1, order: k + 1,
                size: ex.size, ceiling: ex.ceiling,
                bidX: ex.bids[seat], bidY: ey.bids[seat],
                wonX: ex.winner === seat, wonY: ey.winner === seat
              });
            }
          }
        }
      });
    });
    return { rows: rows, changed: changed, totalX: totX, totalY: totY };
  }

  var api = {
    mulberry32: mulberry32, hashString: hashString, makeOrders: makeOrders,
    validBid: validBid, playLeg: playLeg, playDuel: playDuel, BOTS: BOTS,
    botByKey: botByKey, leaderboard: leaderboard, compareVersions: compareVersions,
    ORDERS_PER_DUEL: ORDERS_PER_DUEL, START_CAPACITY: START_CAPACITY, COST_PER_UNIT: COST_PER_UNIT
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.BotArena = api;
})(typeof window !== 'undefined' ? window : globalThis);
