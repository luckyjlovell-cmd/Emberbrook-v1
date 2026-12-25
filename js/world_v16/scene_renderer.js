// Emberbrook: The Quiet Tide v1.0 — Full-World 12-Layer Y-Sorted Renderer
// Dynamically depth-sorts ALL independent objects, chests, echoes, forageables, animals, NPCs & player by ground-contact Y.
(function () {
  class V16SceneRenderer {
    constructor(game) {
      this.game = game;
    }

    render(ctx, scene, timeSec) {
      const g = this.game;
      const st = g.state;
      const p = st.player;
      const images = g.images;
      const T = window.LARKFEN_V16_TEMPLATES.OBJECT_TEMPLATES;

      // LAYER 1: Clean bare base terrain (zero baked-in objects!)
      const bg = images['map_' + scene.id];
      if (bg && bg.naturalWidth) {
        ctx.drawImage(bg, 0, 0, scene.w, scene.h);
      } else {
        ctx.fillStyle = '#4e7844';
        ctx.fillRect(0, 0, scene.w, scene.h);
      }

      // LAYER 2: Animated water surface strictly clipped to waterZones minus bridges/docks
      if (scene.waterZones && scene.waterZones.length && g.environment && typeof g.environment.drawAnimatedWater === 'function') {
        g.environment.drawAnimatedWater(ctx, scene, timeSec, st.time.weather, st.settings.reducedMotion, g.animals, null);
      } else if (scene.id === 'v16_plaza') {
        ctx.save();
        ctx.strokeStyle = 'rgba(215, 248, 255, 0.28)';
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 16; i++) {
          const rx = ((i * 94 + timeSec * 14) % (scene.w - 40)) + 20;
          const ry = 696 + (i % 3) * 18 + Math.sin(timeSec * 1.8 + i) * 2;
          const rw = 26 + (i % 4) * 8;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx + rw, ry);
          ctx.stroke();
        }
        ctx.restore();
      }

      // LAYER 3: Active A* path subtle breadcrumbs
      if (g.pathQueue && g.pathQueue.length) {
        ctx.fillStyle = 'rgba(255, 224, 130, 0.55)';
        for (const wp of g.pathQueue) {
          ctx.beginPath(); ctx.arc(wp.x, wp.y, 3, 0, Math.PI * 2); ctx.fill();
        }
      }

      // LAYER 4: Soft ground-contact shadows for all independent objects (rendered below all grounded entities)
      ctx.save();
      for (const obj of (scene.objects || [])) {
        const tpl = T[obj.templateId];
        if (!tpl || !tpl.shadow) continue;
        const sh = tpl.shadow;
        ctx.fillStyle = `rgba(18, 26, 22, ${sh.opacity || 0.25})`;
        ctx.beginPath();
        ctx.ellipse(obj.x, obj.y + (sh.oy || 0), sh.rx, sh.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // LAYERS 6–8: Dynamic Y-Sorted Queue (Objects + Echoes + Chests + Forage + Animals + NPCs + Player)
      const drawQueue = [];

      // 6a. Independent transparent PNG objects
      for (const obj of (scene.objects || [])) {
        const tpl = T[obj.templateId];
        if (!tpl) continue;
        drawQueue.push({
          sortY: obj.y,
          kind: 'object',
          draw: () => {
            const img = images[tpl.assetKey];
            if (!img || !img.naturalWidth) return;
            const dx = obj.x - tpl.w * tpl.anchorX;
            const dy = obj.y - tpl.h * tpl.anchorY;
            if (tpl.anim && tpl.anim.type === 'sway' && !st.settings.reducedMotion) {
              const sway = Math.sin(timeSec * tpl.anim.speed + obj.x * 0.02) * tpl.anim.amp;
              ctx.save();
              ctx.translate(obj.x, obj.y);
              ctx.transform(1, 0, sway * 0.008, 1, 0, 0);
              ctx.drawImage(img, -tpl.w * tpl.anchorX, -tpl.h * tpl.anchorY, tpl.w, tpl.h);
              ctx.restore();
            } else {
              ctx.drawImage(img, Math.round(dx), Math.round(dy), tpl.w, tpl.h);
            }
          }
        });
      }

      // 6b. Uncollected Echoes
      for (const eid of (scene.echoes || [])) {
        if (st.echoes.includes(eid)) continue;
        const m = window.LARKFEN_WORLD.ECHO_MEMORIES[eid];
        if (!m) continue;
        drawQueue.push({
          sortY: m.y,
          kind: 'echo',
          draw: () => {
            const bob = st.settings.reducedMotion ? 0 : Math.sin(timeSec * 3.0 + m.x) * 3.2;
            ctx.strokeStyle = 'rgba(255, 226, 146, 0.58)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.ellipse(m.x, m.y + 1, 11, 4.2, 0, 0, Math.PI * 2);
            ctx.stroke();
            const grad = ctx.createRadialGradient(m.x, m.y - 12 + bob, 2, m.x, m.y - 12 + bob, 20);
            grad.addColorStop(0, 'rgba(255,246,196,0.92)');
            grad.addColorStop(0.5, 'rgba(255,206,104,0.48)');
            grad.addColorStop(1, 'rgba(255,206,104,0)');
            ctx.fillStyle = grad;
            ctx.beginPath(); ctx.arc(m.x, m.y - 12 + bob, 20, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#fffbe0';
            ctx.beginPath(); ctx.arc(m.x, m.y - 12 + bob, 4.8, 0, Math.PI * 2); ctx.fill();
          }
        });
      }

      // 6c. Illustrated Chests (closed & open states)
      for (const ch of (scene.chests || [])) {
        const isOpen = st.chests.includes(ch.id);
        const style = ch.style || 'wood';
        const sprKey = `chest_${style}_${isOpen ? 'open' : 'closed'}`;
        drawQueue.push({
          sortY: ch.y,
          kind: 'chest',
          draw: () => {
            const spr = images[sprKey] || images.chest_wood_closed || images.chest;
            ctx.fillStyle = 'rgba(20, 16, 12, 0.34)';
            ctx.beginPath();
            ctx.ellipse(ch.x, ch.y + 3, 16, 6.2, 0, 0, Math.PI * 2);
            ctx.fill();
            if (spr) ctx.drawImage(spr, ch.x - 18, ch.y - 30, 36, 36);
          }
        });
      }

      // 6d. Forageables
      for (const fg of (scene.forageables || [])) {
        if (st.foragePicked.includes(fg.id)) continue;
        const it = window.LARKFEN_DB.ITEMS[fg.item];
        drawQueue.push({
          sortY: fg.y,
          kind: 'forage',
          draw: () => {
            ctx.fillStyle = 'rgba(255,245,190,0.3)';
            ctx.beginPath(); ctx.arc(fg.x, fg.y - 4, 12, 0, Math.PI * 2); ctx.fill();
            ctx.font = '15px sans-serif'; ctx.textAlign = 'center';
            ctx.fillText(it?.icon || '🌿', fg.x, fg.y + 1);
          }
        });
      }

      // 6e. Animals & Cat Follower
      for (const a of (g.animals || [])) {
        if (a.region !== scene.id) continue;
        if (a.id === 'cat_pippin' && st.worldFlags.catFollowing) continue;
        drawQueue.push({
          sortY: a.y,
          kind: 'animal',
          draw: () => g.anim.drawAnimal(ctx, images, a, st.settings.reducedMotion)
        });
      }
      if (st.worldFlags.catFollowing && images.cat) {
        drawQueue.push({
          sortY: g.catFollower.y,
          kind: 'cat',
          draw: () => {
            ctx.fillStyle = 'rgba(18,16,12,0.28)';
            ctx.beginPath(); ctx.ellipse(g.catFollower.x, g.catFollower.y + 2, 10, 4, 0, 0, Math.PI * 2); ctx.fill();
            ctx.save();
            ctx.translate(g.catFollower.x, g.catFollower.y);
            if (g.catFollower.facing === 'left') ctx.scale(-1, 1);
            ctx.drawImage(images.cat, -13, -22, 26, 24);
            ctx.restore();
          }
        });
      }

      // 6f. v16.3 4-Direction Sprite-Sheet NPCs for this region (Mira & Pip in village / v16_plaza)
      const coveredNpcIds = new Set();
      if (g.v16Npcs) {
        const regV16Npcs = g.v16Npcs.getRegionNpcs(scene.id);
        for (const npc of regV16Npcs) {
          coveredNpcIds.add(npc.npcId);
          drawQueue.push({
            sortY: npc.y,
            kind: 'npc',
            draw: () => g.v16Npcs.drawNpc(ctx, npc, images)
          });
        }
      }

      // 6g. Standard region NPCs (Bram, Tessa, Finnegan, Vesper, etc.)
      for (const n of (g.npcs || [])) {
        if (n.region !== scene.id || coveredNpcIds.has(n.id)) continue;
        drawQueue.push({
          sortY: n.y,
          kind: 'npc',
          draw: () => g.anim.drawNPC(ctx, images, n, Math.hypot(p.x - n.x, p.y - n.y), st.settings.reducedMotion)
        });
      }

      // 6h. Player (anchored at ground-contact feet: p.x, p.y)
      drawQueue.push({
        sortY: p.y,
        kind: 'player',
        draw: () => {
          const isMoving = g.walkPhase > 0;
          const isSpr = g.sprinting || g.sprintToggled || g.sprintBuffTimer > 0;
          ctx.save();
          if (p.cloakTint === 'forest') ctx.filter = 'hue-rotate(95deg)';
          else if (p.cloakTint === 'indigo') ctx.filter = 'hue-rotate(215deg)';
          else if (p.cloakTint === 'amber') ctx.filter = 'hue-rotate(36deg) saturate(1.25)';
          g.anim.drawPlayer(ctx, images, p, g.walkPhase, isMoving, isSpr, st.settings.reducedMotion);
          ctx.restore();
        }
      });

      // Strict ground-contact depth sort (lower Y renders behind, higher Y renders in front!)
      drawQueue.sort((a, b) => a.sortY - b.sortY);
      for (const item of drawQueue) item.draw();

      // LAYER 9: Subtle highlight ring on nearby interactable
      if (g.nearbyTarget) {
        const t = g.nearbyTarget;
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 224, 128, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(t.x, t.y + 2, 18 + Math.sin(timeSec * 5) * 2, 8, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // LAYER 10: Animated lantern warm glow halos driven dynamically by live objects!
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const obj of (scene.objects || [])) {
        const tpl = T[obj.templateId];
        if (!tpl || !tpl.light) continue;
        const lt = tpl.light;
        const flick = lt.flicker ? (0.90 + Math.sin(timeSec * 5.2 + obj.x * 0.13) * 0.10) : 1;
        const lx = obj.x + (lt.ox || 0);
        const ly = obj.y + (lt.oy || 0);
        const rad = lt.r * flick;
        const grad = ctx.createRadialGradient(lx, ly, 4, lx, ly, rad);
        grad.addColorStop(0, lt.color);
        grad.addColorStop(1, 'rgba(255,210,120,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(lx, ly, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // LAYER 10b: Ambient particles (butterflies, fireflies, rain)
      if (!st.settings.reducedMotion && scene.type === 'exterior') {
        const night = g.isNight();
        for (const pt of (g.particles || [])) {
          if (st.time.weather === 'Rain') {
            ctx.strokeStyle = 'rgba(180,220,255,0.45)';
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(pt.x, pt.y); ctx.lineTo(pt.x - 4, pt.y + 12); ctx.stroke();
          } else if (night && pt.kind === 'firefly') {
            ctx.fillStyle = `rgba(255,235,130,${0.4 + 0.5 * Math.sin(pt.phase * 2)})`;
            ctx.beginPath(); ctx.arc(pt.x, pt.y, 2.2, 0, Math.PI * 2); ctx.fill();
          } else if (!night && pt.kind === 'butterfly') {
            ctx.fillStyle = 'rgba(255,220,165,0.75)';
            ctx.fillRect(pt.x, pt.y, 3, 2);
          }
        }
      }

      // LAYER 10c: Dynamic Day-Night Cycle & Mist Lighting (in full world regions)
      if (scene.id !== 'v16_plaza' && typeof g._drawLighting === 'function') {
        g._drawLighting(ctx, scene);
      }

      // LAYER 11: Exit label pills (always visible in prototype; shown when approaching in full world)
      for (const ex of (scene.exits || [])) {
        if (scene.id !== 'v16_plaza' && Math.hypot(p.x - ex.x, p.y - ex.y) > 150) continue;
        ctx.save();
        ctx.font = '600 12px system-ui, -apple-system, sans-serif';
        const tw = ctx.measureText(ex.label).width;
        const ey = Math.max(20, Math.min(scene.h - 20, ex.y - (ex.y > scene.h - 40 ? 22 : 0)));
        const exX = Math.max(tw / 2 + 16, Math.min(scene.w - tw / 2 - 16, ex.x));
        ctx.fillStyle = 'rgba(18, 25, 22, 0.82)';
        ctx.beginPath();
        ctx.roundRect(exX - tw / 2 - 10, ey - 12, tw + 20, 24, 10);
        ctx.fill();
        ctx.strokeStyle = 'rgba(244, 201, 107, 0.55)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#ffe9b0';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ex.label, exX, ey);
        ctx.restore();
      }

      // LAYER 12: Optional F8 Scene Editor overlay
      if (g.v16Editor && g.v16Editor.active) {
        g.v16Editor.drawOverlay(ctx);
      }
    }
  }

  window.LARKFEN_V16_RENDERER = { V16SceneRenderer };
})();
