// Event-driven HUD controller: club scoreboard, hammer indicator, stone pips & Skip's telemetry dock.

import { CLUB, MATCH, TEAMS, WEIGHT_ZONES } from './constants.js';
import { isFreeGuardZoneActive, measureHouseStones } from './curling-rules.js';
import { describeWeightZone, getTeamTotalScore } from './match-state.js';
import { computeSweepLineBendMetrics } from './sweeping-melts-pebble-line.js';

/** Query and cache all HUD DOM nodes once at startup. */
export function bindHudElements() {
  return {
    modeLabel: document.getElementById('mode-label'),
    scoreHeadRow: document.getElementById('score-head-row'),
    rowRed: document.getElementById('row-red'),
    rowYellow: document.getElementById('row-yellow'),
    hammerRed: document.getElementById('hammer-red'),
    hammerYellow: document.getElementById('hammer-yellow'),
    stonesRed: document.getElementById('stones-red'),
    stonesYellow: document.getElementById('stones-yellow'),
    totalRed: document.getElementById('total-red'),
    totalYellow: document.getElementById('total-yellow'),
    hudEnd: document.getElementById('hud-end'),
    hudTurn: document.getElementById('hud-turn'),
    btnSound: document.getElementById('btn-sound'),
    btnMode: document.getElementById('btn-mode'),
    btnRestart: document.getElementById('btn-restart'),

    // Floating arena banner & start ribbon
    bannerToast: document.getElementById('banner-toast'),
    bannerTitle: document.getElementById('banner-title'),
    bannerSub: document.getElementById('banner-sub'),
    startRibbon: document.getElementById('start-ribbon'),
    btnPlayAI: document.getElementById('btn-play-ai'),
    btnPlay2P: document.getElementById('btn-play-2p'),

    // Skip's Broadcast Telemetry Dock (lower-right)
    houseLeaderBadge: document.getElementById('house-leader-badge'),
    houseRankList: document.getElementById('house-rank-list'),
    fgzPill: document.getElementById('fgz-pill'),
    sweepMeterBar: document.getElementById('sweep-meter-bar'),
    sweepMeterText: document.getElementById('sweep-meter-text'),
    presetButtonsWrap: document.getElementById('preset-buttons'),
    btnSkipHint: document.getElementById('btn-skip-hint'),
    dockTacticsTitle: document.getElementById('dock-tactics-title'),
    tacticalPlanList: document.getElementById('tactical-plan-list'),
    shotLogList: document.getElementById('shot-log-list'),

    // Non-blocking End Complete card inside Telemetry Dock
    dockPlaySection: document.getElementById('dock-play-section'),
    dockEndCard: document.getElementById('dock-end-card'),
    endCardTag: document.getElementById('end-card-tag'),
    endCardTitle: document.getElementById('end-card-title'),
    endCardSub: document.getElementById('end-card-sub'),
    endCardScoreline: document.getElementById('end-card-scoreline'),
    endCardStats: document.getElementById('end-card-stats'),
    btnNextEnd: document.getElementById('btn-next-end'),

    // Bottom Delivery Console
    weightSlider: document.getElementById('weight-slider'),
    weightReadout: document.getElementById('weight-readout'),
    btnSpinCCW: document.getElementById('btn-spin-ccw'),
    btnSpinCW: document.getElementById('btn-spin-cw'),
    aimReadout: document.getElementById('aim-readout'),
    staminaBar: document.getElementById('stamina-bar'),
    staminaText: document.getElementById('stamina-text'),
    btnDeliver: document.getElementById('btn-deliver'),
    btnSweep: document.getElementById('btn-sweep'),
    statusLive: document.getElementById('status'),
  };
}

/** Synchronize scoreboard, telemetry dock, and delivery controls with current match state. */
export function renderHud(ui, state, onSelectPlan = null) {
  const redTotal = getTeamTotalScore(state.scores.red);
  const yellowTotal = getTeamTotalScore(state.scores.yellow);

  ui.modeLabel.textContent = `${CLUB.sheetLabel} · ${state.mode === '1p' ? '1P vs Skip AI' : '2P Local'} · ${state.totalEnds}-End Match`;
  ui.btnMode.textContent = state.mode === '1p' ? '1P vs AI' : '2P Local';

  syncScoreTableColumns(ui, state);

  ui.totalRed.textContent = String(redTotal);
  ui.totalYellow.textContent = String(yellowTotal);
  ui.hammerRed.classList.toggle('hidden', state.hammer !== 'red');
  ui.hammerYellow.classList.toggle('hidden', state.hammer !== 'yellow');
  ui.rowRed.classList.toggle('active-turn', state.currentTeam === 'red' && state.phase !== 'scoring' && state.phase !== 'gameover');
  ui.rowYellow.classList.toggle('active-turn', state.currentTeam === 'yellow' && state.phase !== 'scoring' && state.phase !== 'gameover');

  renderStonePips(ui.stonesRed, 'red', state.stonesRemaining.red);
  renderStonePips(ui.stonesYellow, 'yellow', state.stonesRemaining.yellow);

  ui.hudEnd.textContent = state.end > MATCH.regulationEnds ? `EX (${state.end})` : `${state.end} / ${state.totalEnds}`;
  if (state.phase === 'scoring' || state.phase === 'gameover') {
    ui.hudTurn.textContent = state.phase === 'gameover' ? 'FINAL' : 'MEASURED';
    ui.hudTurn.className = 'meta-value brass-text';
  } else {
    ui.hudTurn.textContent = TEAMS[state.currentTeam].name;
    ui.hudTurn.className = `meta-value ${state.currentTeam === 'red' ? 'red-text' : 'yellow-text'}`;
  }

  // Delivery controls
  const zone = describeWeightZone(state.weight);
  ui.weightSlider.value = String(Math.round(state.weight));
  ui.weightSlider.disabled = state.phase !== 'aiming' || state.isAITurn;
  ui.weightReadout.textContent = `${Math.round(state.weight)}% · ${zone.label}`;

  ui.btnSpinCCW.classList.toggle('active', state.curlDir === -1);
  ui.btnSpinCW.classList.toggle('active', state.curlDir === 1);

  const deg = (state.aimAngle * 180) / Math.PI;
  const dir = Math.abs(deg) < 0.2 ? 'Center' : deg < 0 ? 'Left' : 'Right';
  ui.aimReadout.textContent = `${deg >= 0 ? '+' : ''}${deg.toFixed(1)}° ${dir}`;

  const staminaPct = Math.round(state.sweepStamina);
  ui.staminaBar.style.width = `${staminaPct}%`;
  ui.staminaText.textContent = `${staminaPct}%`;

  const canDeliver = state.phase === 'aiming' && !state.isAITurn;
  const showSweep = state.phase === 'sliding' && !state.isAITurn;
  ui.btnDeliver.classList.toggle('hidden', showSweep);
  ui.btnDeliver.disabled = !canDeliver;
  ui.btnSweep.classList.toggle('hidden', !showSweep);
  ui.btnSweep.classList.toggle('is-sweeping', showSweep && state.sweeping);

  // Start welcome ribbon (never blurs the sheet!)
  ui.startRibbon.classList.toggle('hidden', state.phase !== 'title');

  // Floating status banner
  if (state.banner) {
    ui.bannerTitle.textContent = state.banner;
    ui.bannerSub.textContent = state.bannerSub || '';
    ui.bannerSub.classList.toggle('hidden', !state.bannerSub);
    ui.bannerToast.classList.remove('hidden');
  } else {
    ui.bannerToast.classList.add('hidden');
  }

  renderTelemetryDock(ui, state, redTotal, yellowTotal, onSelectPlan);

  ui.statusLive.textContent = `End ${state.end}, ${TEAMS[state.currentTeam].name} turn, score Crimson ${redTotal} Amber ${yellowTotal}`;
}

function syncScoreTableColumns(ui, state) {
  const numEnds = state.totalEnds;
  const existingCols = ui.rowRed.querySelectorAll('.end-cell').length;

  if (existingCols !== numEnds) {
    // Rebuild header & end cells cleanly when an Extra End is added
    const headHtml = ['<th>TEAM</th>'];
    for (let i = 1; i <= numEnds; i++) {
      headHtml.push(`<th>${i > MATCH.regulationEnds ? 'EX' : i}</th>`);
    }
    headHtml.push('<th class="total-col">TOT</th>');
    ui.scoreHeadRow.innerHTML = headHtml.join('');

    for (const row of [ui.rowRed, ui.rowYellow]) {
      row.querySelectorAll('.end-cell').forEach((n) => n.remove());
      const totCell = row.querySelector('.total-col');
      for (let i = 0; i < numEnds; i++) {
        const td = document.createElement('td');
        td.className = 'end-cell';
        td.textContent = '-';
        row.insertBefore(td, totCell);
      }
    }
  }

  const redCells = ui.rowRed.querySelectorAll('.end-cell');
  const yellowCells = ui.rowYellow.querySelectorAll('.end-cell');
  for (let i = 0; i < numEnds; i++) {
    const isCurrent = i === state.end - 1 && state.phase !== 'scoring' && state.phase !== 'gameover';
    const rVal = state.scores.red[i];
    const yVal = state.scores.yellow[i];
    redCells[i].textContent = rVal === null ? '·' : String(rVal);
    yellowCells[i].textContent = yVal === null ? '·' : String(yVal);
    redCells[i].classList.toggle('current-end', isCurrent);
    yellowCells[i].classList.toggle('current-end', isCurrent);
    redCells[i].classList.toggle('scored-tile', typeof rVal === 'number' && rVal > 0);
    yellowCells[i].classList.toggle('scored-tile', typeof yVal === 'number' && yVal > 0);
  }
}

function renderStonePips(container, team, remaining) {
  container.innerHTML = '';
  for (let i = 0; i < MATCH.stonesPerTeam; i++) {
    const pip = document.createElement('span');
    pip.className = `pip ${team}${i >= remaining ? ' used' : ''}`;
    container.appendChild(pip);
  }
}

function renderTelemetryDock(ui, state, redTotal, yellowTotal, onSelectPlan) {
  const house = measureHouseStones(state.stones);

  // Live House Count & Caliper Distances
  if (house.team) {
    ui.houseLeaderBadge.textContent = `${TEAMS[house.team].name} LAYING ${house.points}`;
    ui.houseLeaderBadge.className = `leader-badge ${house.team}`;
  } else {
    ui.houseLeaderBadge.textContent = 'HOUSE OPEN · 0';
    ui.houseLeaderBadge.className = 'leader-badge neutral';
  }

  ui.houseRankList.innerHTML = '';
  if (house.ranked.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'rank-empty';
    empty.textContent = 'No stones currently biting the 12-foot rings';
    ui.houseRankList.appendChild(empty);
  } else {
    house.ranked.slice(0, 4).forEach((entry, idx) => {
      const row = document.createElement('div');
      const isCounting = idx < house.points;
      row.className = `rank-row${isCounting ? ' counting' : ''}`;
      const barPct = Math.max(8, Math.min(100, 100 - (entry.dist / 2.18) * 86));
      row.innerHTML = `
        <span class="rank-num">#${idx + 1}</span>
        <span class="stone-dot ${entry.stone.team}"></span>
        <span class="rank-team">${TEAMS[entry.stone.team].short}</span>
        <span class="rank-bar-track"><span class="rank-bar-fill ${entry.stone.team}" style="width:${barPct.toFixed(0)}%"></span></span>
        <span class="rank-cm">${entry.cm}cm</span>
      `;
      ui.houseRankList.appendChild(row);
    });
  }

  // Free Guard Zone status badge
  const nextRock = state.stonesThrownInEnd + (state.phase === 'aiming' ? 1 : 0);
  const fgzActive = isFreeGuardZoneActive(nextRock);
  ui.fgzPill.textContent = fgzActive
    ? `FGZ ACTIVE · ROCK ${Math.min(nextRock, MATCH.freeGuardRockLimit)}/${MATCH.freeGuardRockLimit}`
    : 'FREE GUARD ZONE LIFTED';
  ui.fgzPill.className = `fgz-pill ${fgzActive ? 'active' : 'open'}`;

  // Sweep Thermal Polish Meter
  const heatPct = Math.round(state.sweepIntensity * 100);
  ui.sweepMeterBar.style.width = `${heatPct}%`;
  const sweepMetrics = computeSweepLineBendMetrics(state.sweepIntensity);
  if (heatPct > 10) {
    ui.sweepMeterText.textContent = `POLISHING · +${sweepMetrics.carryMeters.toFixed(1)}m carry · -${sweepMetrics.curlCutPct}% curl`;
    ui.sweepMeterText.classList.add('sweeping-live');
  } else if (state.polishedLanes && state.polishedLanes.length > 0) {
    ui.sweepMeterText.textContent = `${state.polishedLanes.length} polished lane${state.polishedLanes.length > 1 ? 's' : ''} active on ice · Hold Space to sweep`;
    ui.sweepMeterText.classList.remove('sweeping-live');
  } else {
    ui.sweepMeterText.textContent = 'Hold Space / Mouse while sliding to bend line';
    ui.sweepMeterText.classList.remove('sweeping-live');
  }

  // Show End Complete / Game Over Card inside the right dock (keeps sheet 100% sharp!)
  const isEndScreen = state.phase === 'scoring' || state.phase === 'gameover';
  ui.dockPlaySection.classList.toggle('hidden', isEndScreen);
  ui.dockEndCard.classList.toggle('hidden', !isEndScreen);

  if (isEndScreen && state.lastEndResult) {
    const r = state.lastEndResult;
    if (state.phase === 'gameover') {
      ui.endCardTag.textContent = 'FINAL STANDINGS';
      ui.endCardTitle.textContent = redTotal > yellowTotal
        ? `CRIMSON WINS ${redTotal}–${yellowTotal}!`
        : `AMBER WINS ${yellowTotal}–${redTotal}!`;
      ui.endCardSub.textContent = 'Alderwick Curling Hall Championship Match Complete.';
      ui.btnNextEnd.textContent = 'Play New Match';
    } else {
      ui.endCardTag.textContent = `END ${state.end} MEASURED`;
      ui.endCardTitle.textContent = r.team
        ? `${TEAMS[r.team].name} SCORES ${r.points}!`
        : 'BLANK END (0–0)';
      ui.endCardSub.textContent = r.needsExtraEnd
        ? `Tied ${redTotal}–${yellowTotal}! Hammer stays with ${TEAMS[r.nextHammer].name} for Extra End.`
        : `Hammer passes to ${TEAMS[r.nextHammer].name} for End ${state.end + 1}.`;
      ui.btnNextEnd.textContent = r.needsExtraEnd ? 'Start Extra End →' : `Start End ${state.end + 1} →`;
    }
    ui.endCardScoreline.textContent = `MATCH SCORE · CRIMSON ${redTotal} — AMBER ${yellowTotal}`;
    if (ui.endCardStats) {
      const lanes = state.polishedLanes ? state.polishedLanes.length : 0;
      const sweptM = (state.totalSweptMeters || 0).toFixed(1);
      ui.endCardStats.textContent = `Swept: ${sweptM}m · Polish Lanes: ${lanes} · Hammer: ${TEAMS[r.nextHammer].short}`;
    }
  } else {
    // Highlight active quick-shot preset button
    const activeZone = describeWeightZone(state.weight);
    ui.presetButtonsWrap.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.zone === activeZone.id);
      btn.disabled = state.phase !== 'aiming' || state.isAITurn;
    });
    ui.btnSkipHint.classList.toggle('active', state.showSkipHint);
    ui.btnSkipHint.disabled = state.phase !== 'aiming' || state.isAITurn;

    const showPlans = state.phase === 'aiming' && state.tacticalPlans && state.tacticalPlans.length > 0;
    if (ui.dockTacticsTitle) {
      ui.dockTacticsTitle.textContent = showPlans ? 'SKIP TACTICAL PLANS' : 'SHOT CALLS & LOG';
    }
    if (ui.tacticalPlanList) {
      ui.tacticalPlanList.classList.toggle('hidden', !showPlans);
      ui.shotLogList.classList.toggle('hidden', showPlans);
      if (showPlans) {
        ui.tacticalPlanList.innerHTML = '';
        for (const plan of state.tacticalPlans) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `plan-row${plan.recommended ? ' recommended' : ''}`;
          btn.innerHTML = `
            <span class="plan-name">${plan.name}</span>
            <span class="plan-meta">${plan.weight}% · ${plan.outcome}</span>
            <span class="plan-tradeoff">${plan.tradeoff}</span>
          `;
          btn.addEventListener('click', () => {
            if (onSelectPlan) onSelectPlan(plan);
          });
          ui.tacticalPlanList.appendChild(btn);
        }
      }
    }

    // Shot log feed
    ui.shotLogList.innerHTML = '';
    if (state.shotLog.length === 0) {
      const li = document.createElement('div');
      li.className = 'log-empty';
      li.textContent = 'Aim on the sheet or House Cam to deliver.';
      ui.shotLogList.appendChild(li);
    } else {
      state.shotLog.slice(0, 3).forEach((entry) => {
        const li = document.createElement('div');
        li.className = 'log-row';
        li.innerHTML = `
          <span class="stone-dot ${entry.team}"></span>
          <span class="log-label">E${entry.end} ${entry.label}</span>
          <span class="log-weight">${entry.weight}%</span>
        `;
        ui.shotLogList.appendChild(li);
      });
    }
  }
}

/** Populate the 5 quick weight preset buttons once on startup. */
export function buildPresetButtons(container, onSelectWeight) {
  container.innerHTML = '';
  WEIGHT_ZONES.forEach((z, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-btn';
    btn.dataset.zone = z.id;
    btn.innerHTML = `<span class="preset-key">${idx + 1}</span>${z.short}`;
    btn.addEventListener('click', () => onSelectWeight(z.targetWeight));
    container.appendChild(btn);
  });
}
