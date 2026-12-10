<script lang="ts">
  import { onMount } from 'svelte';
  import { RNG } from '@ironarachne/rng';
  import GeneratorPage from '$components/layout/GeneratorPage.svelte';
  import SeedControls from '$components/common/SeedControls.svelte';
  import BaseButton from '$components/common/BaseButton.svelte';
  import { downloadTextFile } from '$lib/download';
  import {
    WRITING_MEDIA,
    WRITING_SYSTEM_TYPES,
    drawGrapheme,
    drawTextSign,
    generateWritingSystem,
    glyphSvg,
    realizeComponent,
    sampleSvg,
    specimenSvg,
    measureGlyph,
    inventoryScores,
    type Drawing,
    type WritingMedium,
    type WritingSystemType,
    type WritingSystem,
  } from '$lib/glyphs';

  let seed = $state(''),
    lockSeed = $state(false);
  let type = $state<WritingSystemType>('alphabet'),
    medium = $state<WritingMedium>('reed');
  let generations = $state(0),
    pictographs = $state(false);
  let selected = $state(0),
    downloadFailed = $state(false);
  let result = $state.raw<WritingSystem | null>(null);
  let seeds: RNG;
  function generate() {
    if (!lockSeed) seed = seeds.randomString(12);
    result = generateWritingSystem(seed, { type, medium, generations, pictographs });
    selected = 0;
    downloadFailed = false;
  }
  onMount(() => {
    seeds = new RNG(Date.now());
    generate();
  });
  const era = $derived(result?.history.at(-1));
  const scores = $derived.by(() => {
    if (!result || !era) return null;
    const script = result,
      current = era;
    return inventoryScores(
      current.forms.map((graph, i) =>
        measureGlyph(graph, drawGrapheme(script, i), current.components),
      ),
    );
  });
  function download() {
    if (result)
      downloadFailed = !downloadTextFile(
        specimenSvg(result),
        'writing-system.svg',
        'image/svg+xml',
      );
  }
</script>

{#snippet glyph(drawing: Drawing, caption: string, cap: 'round' | 'butt' | 'square')}
  <figure>
    <img
      src={'data:image/svg+xml;charset=utf-8,' +
        encodeURIComponent(glyphSvg(drawing, caption, cap))}
      alt={caption}
      width="100"
      height="100"
    />
    <figcaption>{caption}</figcaption>
  </figure>
{/snippet}

<GeneratorPage toolPath="/writing-system" title="Writing System Generator">
  <SeedControls bind:seed bind:lockSeed />
  <div class="settings">
    <label
      >Writing system <select bind:value={type}
        >{#each WRITING_SYSTEM_TYPES as kind (kind)}<option value={kind}>{kind}</option
          >{/each}</select
      ></label
    >
    <label
      >Writing medium <select bind:value={medium}
        >{#each WRITING_MEDIA as tool (tool)}<option value={tool}>{tool}</option>{/each}</select
      ></label
    >
    <label
      >Generations <select bind:value={generations}
        >{#each [0, 1, 2, 3, 4] as n (n)}<option value={n}>{n}</option>{/each}</select
      ></label
    >
    <label><input type="checkbox" bind:checked={pictographs} /> Pictographic ancestors</label>
  </div>
  <div class="actions">
    <BaseButton onclick={generate} variant="primary">Generate</BaseButton>
    {#if result}<BaseButton onclick={download}>Download SVG</BaseButton>{/if}
  </div>
  {#if downloadFailed}<p role="status">The browser could not download the specimen.</p>{/if}
  {#if result && era}
    {@const script = result}
    {@const cap = era.vocabulary.terminal}
    <h2>Sample writing</h2>
    <p class="summary">
      {script.type} · {script.medium} · {script.inventory.graphemes.length} graphemes · Seed
      <code>{script.seed}</code>
    </p>
    <img
      class="sample"
      src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sampleSvg(script))}
      alt="Six words in the generated writing system"
    />
    <p>
      Strokes use {era.vocabulary.allowed.join(', ')} forms with {cap} terminals.
      {#if script.rules.length}
        An unmarked base carries /{script.inherentVowel}/. Other vowels use marks
        {script.rules[0].zone === 'left' || script.rules[0].zone === 'right'
          ? 'to the ' + script.rules[0].zone + ' of'
          : script.rules[0].zone} the base.{/if}
    </p>
    <h2>Grapheme inventory</h2>
    {#each script.families as family (family.id)}
      <h3>{family.id} · {family.template}</h3>
      <div class="signs">
        {#each script.familyIds as id, i (script.inventory.graphemes[i].id)}
          {#if id === family.id}{@render glyph(
              drawGrapheme(script, i),
              script.inventory.graphemes[i].reading,
              cap,
            )}{/if}
        {/each}
      </div>
    {/each}
    {#if script.inherentVowel}
      {@const vowels = [script.inherentVowel, ...script.rules.map((rule) => rule.vowel)]}
      <h3>Vowel marks</h3>
      <div class="signs">
        {#each script.rules as rule (rule.vowel)}{@render glyph(
            rule.strokes,
            rule.vowel,
            cap,
          )}{/each}
      </div>
      <details>
        <summary>Consonant × vowel matrix</summary>
        {#each era.forms as _, i (i)}
          <div class="matrix">
            {#each vowels as vowel, j (vowel)}{@render glyph(
                drawTextSign(script, i * vowels.length + j),
                script.inventory.graphemes[i].reading + vowel,
                cap,
              )}{/each}
          </div>
        {/each}
      </details>
    {/if}
    {#if script.history.length > 1 || script.motifs.length}
      <h2>Glyph ancestry</h2>
      <label
        >Grapheme <select bind:value={selected}
          >{#each era.forms as _, i (i)}<option value={i}
              >{script.inventory.graphemes[i].reading}</option
            >{/each}</select
        ></label
      >
      <div class="lineage">
        {#each script.history as generation, stage (stage)}
          <div>
            {@render glyph(
              drawGrapheme(script, selected, stage),
              stage ? 'Generation ' + stage : 'Ancestor',
              generation.vocabulary.terminal,
            )}<small>{generation.changes[selected]}</small>
          </div>
        {/each}
      </div>
    {/if}
    <details>
      <summary>Components and quality scores</summary>
      <div class="signs">
        {#each era.components as c (c.id)}{@render glyph(
            realizeComponent(c, era.vocabulary, { x: 0.18, y: 0.64 }, { x: 0.82, y: 0.36 }),
            c.id,
            cap,
          )}{/each}
      </div>
      {#if scores}<p>
          Closest pair distance {scores.distinctiveness.toFixed(2)} · Inventory coherence {scores.coherence.toFixed(
            2,
          )}
        </p>{/if}
      <p>
        Family selection used {script.reports.reduce((sum, r) => sum + r.attempts, 0)} candidates.
        {script.reports.filter((r) => !r.metThresholds).length} signs exhausted the attempt budget below
        threshold.
      </p>
      {#each [...new Set(script.reports.flatMap((r) => r.reasons))] as reason (reason)}<p>
          Candidate rejection — {reason}
        </p>{/each}
    </details>
  {/if}
</GeneratorPage>

<style>
  .settings,
  .actions,
  .lineage {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--s4);
    margin-block: var(--s4);
  }
  .settings label {
    display: flex;
    align-items: center;
    gap: var(--s2);
  }
  .sample {
    width: 100%;
    max-width: 38rem;
    display: block;
  }
  .summary {
    overflow-wrap: anywhere;
  }
  .signs {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(3.7rem, 1fr));
    gap: 0.35rem;
  }
  .matrix {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    margin-block: 0.4rem;
  }
  figure {
    margin: 0;
    text-align: center;
    min-width: 0;
  }
  figure img {
    height: auto;
    display: block;
    width: 100%;
    max-width: 4rem;
    margin: auto;
    background: #fbf8ee;
    color: #24382f;
  }
  figcaption {
    font-size: 0.85rem;
    overflow-wrap: anywhere;
  }
  .lineage > div {
    max-width: 8rem;
  }
  details {
    margin-block: 1rem;
  }
</style>
