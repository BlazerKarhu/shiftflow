<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useTemplateRef } from 'vue'
import type { DemoSnapshot, ReplacementOptions } from '../../shared/types/demo-api.ts'
import type { IneligibilityReason } from '../../shared/types/scheduling.ts'
import AppDialog from './components/AppDialog.vue'
import ShiftList from './components/ShiftList.vue'
import { createDemoClient, describeRequestError, isExpiredSession } from './services/demo-api'
import { createClock } from './services/format'

type DemoShift = DemoSnapshot['shifts'][number]
type Confirmation =
  | { kind: 'absence'; employee: DemoSnapshot['employees'][number]; affectedShifts: DemoShift[] }
  | { kind: 'reset' }

const client = createDemoClient()
const snapshot = ref<DemoSnapshot>()
const loading = ref(true)
const busy = ref(false)
const notice = ref('')
const error = ref('')
const modalError = ref('')
const absenceEmployeeId = ref<number | ''>('')
const confirmation = ref<Confirmation>()
const confirmDialog = ref<InstanceType<typeof AppDialog>>()
const replacementDialog = ref<InstanceType<typeof AppDialog>>()
const shiftHeading = useTemplateRef('shiftHeading')
const selectedShift = ref<DemoShift>()
const candidates = ref<ReplacementOptions['candidates']>()
const loadingCandidates = ref(false)
let candidateRequest = 0

const openShifts = computed(() => snapshot.value?.shifts.filter((shift) => shift.employeeId === null) ?? [])
const staffedShifts = computed(() => snapshot.value?.shifts.filter((shift) => shift.employeeId !== null) ?? [])
const absenceOptions = computed(() => snapshot.value?.employees.filter((employee) => employee.active && !employee.absent) ?? [])
const hasCandidates = computed(() => candidates.value?.some((candidate) => candidate.eligible))
const formatTime = computed(() => createClock(snapshot.value?.timeZone ?? 'Europe/Helsinki'))
const reasonText: Record<IneligibilityReason, string> = {
  inactive: 'Ei aktiivinen',
  absent: 'Poissa vuoron aikana',
  insufficient_availability: 'Työaika ei kata koko vuoroa',
  overlapping_shift: 'Päällekkäinen vuoro',
}

function clearExpiredSession() {
  client.discardSession()
  confirmDialog.value?.close()
  replacementDialog.value?.close()
  snapshot.value = undefined
}

async function loadDashboard() {
  loading.value = true
  error.value = ''
  try {
    try {
      snapshot.value = await client.snapshot(true)
    } catch (failure) {
      if (!isExpiredSession(failure)) throw failure
      client.discardSession()
      snapshot.value = await client.snapshot()
      notice.value = 'Edellinen demoistunto vanheni. Uusi istunto on aloitettu.'
    }
  } catch (failure) {
    error.value = describeRequestError(failure)
  } finally {
    loading.value = false
  }
}

async function showConfirmation(value: Confirmation) {
  confirmation.value = value
  modalError.value = ''
  await nextTick()
  confirmDialog.value?.open()
}

function confirmAbsence() {
  const employee = absenceOptions.value.find(({ id }) => id === absenceEmployeeId.value)
  if (!employee) return
  const affectedShifts = staffedShifts.value.filter((shift) => shift.employeeId === employee.id)
  void showConfirmation({ kind: 'absence', employee, affectedShifts })
}

async function loadCandidates() {
  const shift = selectedShift.value
  if (!shift) return
  const request = ++candidateRequest
  loadingCandidates.value = true
  modalError.value = ''
  try {
    const response = await client.replacements(shift.id)
    if (request === candidateRequest) {
      candidates.value = response.candidates.toSorted((first, second) => Number(second.eligible) - Number(first.eligible))
    }
  } catch (failure) {
    if (request !== candidateRequest) return
    if (isExpiredSession(failure)) {
      clearExpiredSession()
      error.value = describeRequestError(failure)
    } else {
      modalError.value = describeRequestError(failure)
    }
  } finally {
    if (request === candidateRequest) loadingCandidates.value = false
  }
}

function openReplacement(shift: DemoShift) {
  selectedShift.value = shift
  candidates.value = undefined
  replacementDialog.value?.open()
  void loadCandidates()
}

function closeReplacement() {
  candidateRequest += 1
  selectedShift.value = undefined
  candidates.value = undefined
  loadingCandidates.value = false
}

async function runChange(
  action: () => Promise<{ message: string; updated?: DemoSnapshot }>,
  dialog: InstanceType<typeof AppDialog> | undefined,
) {
  if (busy.value) return
  busy.value = true
  modalError.value = ''
  notice.value = ''
  try {
    const { message, updated } = await action()
    notice.value = message
    dialog?.close()
    try {
      snapshot.value = updated ?? await client.snapshot()
      await nextTick()
      shiftHeading.value?.focus()
    } catch (failure) {
      if (isExpiredSession(failure)) clearExpiredSession()
      snapshot.value = undefined
      error.value = describeRequestError(failure)
    }
  } catch (failure) {
    if (isExpiredSession(failure)) {
      clearExpiredSession()
      error.value = describeRequestError(failure)
    } else {
      modalError.value = describeRequestError(failure)
    }
  } finally {
    busy.value = false
  }
}

function applyConfirmation() {
  const pending = confirmation.value
  if (!pending) return
  void runChange(async () => {
    if (pending.kind === 'reset') {
      const updated = await client.reset()
      absenceEmployeeId.value = ''
      return { message: 'Demon alkuperäiset tiedot palautettiin.', updated }
    }

    const { releasedShiftIds } = await client.registerAbsence(pending.employee.id)
    absenceEmployeeId.value = ''
    const count = releasedShiftIds.length
    const releaseMessage = count === 0 ? 'Vuoroja ei vapautunut.'
      : count === 1 ? 'Yksi vuoro vapautui.' : `${count} vuoroa vapautui.`
    return { message: `Poissaolo kirjattu. ${releaseMessage}` }
  }, confirmDialog.value)
}

function assignCandidate(candidate: ReplacementOptions['candidates'][number]) {
  const shift = selectedShift.value
  if (!shift) return
  void runChange(async () => {
    await client.assign(shift.id, candidate.id)
    return { message: `${candidate.name} nimettiin vuoroon.` }
  }, replacementDialog.value)
}

onMounted(loadDashboard)
</script>

<template>
  <header class="site-header">
    <div class="page-width header-inner">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span>
        <span>ShiftFlow</span>
      </div>
      <button v-if="snapshot" type="button" class="button button-header" :disabled="busy" @click="showConfirmation({ kind: 'reset' })">
        Nollaa demo
      </button>
    </div>
  </header>

  <main class="page-width dashboard">
    <div class="page-heading">
      <h1>Siivousvuorojen hallinta</h1>
      <p v-if="snapshot" class="demo-date">Demopäivä <strong>{{ snapshot.date }}</strong></p>
    </div>

    <p v-if="notice" class="feedback feedback-success" role="status">{{ notice }}</p>
    <p v-if="error" class="feedback feedback-error" role="alert">{{ error }}</p>
    <p v-if="loading" class="loading-panel" role="status">Ladataan vuoroja… Demo voi käynnistyä noin minuutin ajan tauon jälkeen.</p>
    <button v-else-if="!snapshot" class="button button-primary" type="button" @click="loadDashboard">
      Yritä uudelleen
    </button>

    <template v-if="snapshot">
      <dl class="summary" aria-label="Päivän vuorot ja poissaolot">
        <div class="summary-card">
          <dt>Vuoroja yhteensä</dt><dd>{{ snapshot.summary.total }}</dd>
        </div>
        <div class="summary-card summary-staffed">
          <dt>Miehitetty</dt><dd>{{ snapshot.summary.staffed }}</dd>
        </div>
        <div class="summary-card summary-open">
          <dt>Ilman tekijää</dt><dd>{{ snapshot.summary.unstaffed }}</dd>
        </div>
        <div class="summary-card">
          <dt>Poissa</dt><dd>{{ snapshot.summary.absent }}</dd>
        </div>
      </dl>

      <div class="dashboard-grid">
        <div class="schedule">
          <section class="panel open-panel" aria-labelledby="open-heading">
            <div class="panel-heading">
              <h2 id="open-heading" ref="shiftHeading" tabindex="-1">Vuorot ilman tekijää</h2>
            </div>
            <ShiftList :shifts="openShifts" :employees="snapshot.employees" :time-zone="snapshot.timeZone" open :disabled="busy" @replace="openReplacement" />
          </section>
          <section class="panel staffed-panel" aria-labelledby="staffed-heading">
            <div class="panel-heading"><h2 id="staffed-heading">Miehitetyt vuorot</h2></div>
            <ShiftList :shifts="staffedShifts" :employees="snapshot.employees" :time-zone="snapshot.timeZone" :open="false" />
          </section>
        </div>

        <aside class="team">
          <section class="panel absence-panel" aria-labelledby="absence-heading">
            <div class="panel-heading"><h2 id="absence-heading">Kirjaa poissaolo</h2></div>
            <form class="absence-form" @submit.prevent="confirmAbsence">
              <label for="absence-employee">Työntekijä</label>
              <select id="absence-employee" v-model="absenceEmployeeId" :disabled="busy || absenceOptions.length === 0" required>
                <option disabled value="">Valitse työntekijä</option>
                <option v-for="employee in absenceOptions" :key="employee.id" :value="employee.id">{{ employee.name }}</option>
              </select>
              <p v-if="!absenceOptions.length" class="helper-text">Valittavia työntekijöitä ei ole.</p>
              <button class="button button-primary" type="submit" :disabled="busy || absenceEmployeeId === ''">Kirjaa poissaolo</button>
            </form>
          </section>
          <section class="panel team-panel" aria-labelledby="team-heading">
            <div class="panel-heading"><h2 id="team-heading">Työntekijät</h2></div>
            <ul class="team-list">
              <li v-for="employee in snapshot.employees" :key="employee.id">
                <div>
                  <p>{{ employee.name }}</p>
                  <p class="helper-text">
                    <template v-if="employee.availability.length">
                      Työaika {{ employee.availability.map(({ startsAt, endsAt }) => `${formatTime(startsAt)}–${formatTime(endsAt)}`).join(', ') }}
                    </template>
                    <template v-else>Ei ilmoitettua työaikaa</template>
                  </p>
                </div>
                <span v-if="employee.absent" class="status status-open">Poissa</span>
                <span v-else-if="!employee.active" class="status">Ei aktiivinen</span>
                <span v-else class="status status-staffed">Aktiivinen</span>
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </template>
  </main>

  <AppDialog ref="confirmDialog" :title="confirmation?.kind === 'reset' ? 'Nollaa demo' : 'Vahvista poissaolo'" :busy="busy">
    <p v-if="confirmation?.kind === 'reset'">Demon vuorot ja poissaolot palautetaan alkuperäiseen tilaan.</p>
    <template v-else-if="confirmation?.kind === 'absence'">
      <p>Kirjataanko työntekijälle <strong>{{ confirmation.employee.name }}</strong> poissaolo päivälle {{ snapshot?.date }}?</p>
      <template v-if="confirmation.affectedShifts.length">
        <p id="affected-shifts-label" class="mt-4 font-semibold">Vapautuvat vuorot</p>
        <ul class="candidate-list" aria-labelledby="affected-shifts-label">
          <li v-for="shift in confirmation.affectedShifts" :key="shift.id">
            <div class="shift-location">
              <strong>{{ shift.customer.location }}</strong>
              <p>{{ shift.customer.name }}</p>
            </div>
            <span class="shift-time">{{ formatTime(shift.startsAt) }}–{{ formatTime(shift.endsAt) }}</span>
          </li>
        </ul>
      </template>
      <p v-else class="mt-4">Poissaolo ei vapauta yhtään vuoroa.</p>
    </template>
    <p v-if="modalError" class="feedback feedback-error" role="alert">{{ modalError }}</p>
    <button class="button button-primary dialog-action" type="button" :disabled="busy" @click="applyConfirmation">
      {{ busy ? 'Tallennetaan…' : confirmation?.kind === 'reset' ? 'Palauta demotiedot' : 'Vahvista poissaolo' }}
    </button>
  </AppDialog>

  <AppDialog ref="replacementDialog" title="Etsi sijainen" :busy="busy" @close="closeReplacement">
    <p v-if="selectedShift" class="dialog-context">{{ selectedShift.customer.location }}</p>
    <p v-if="loadingCandidates" role="status">Haetaan sijaisia…</p>
    <template v-else>
      <p v-if="modalError" class="feedback feedback-error" role="alert">{{ modalError }}</p>
      <button v-if="modalError && !candidates" class="button button-secondary" type="button" @click="loadCandidates">Yritä uudelleen</button>
      <template v-if="candidates">
        <p v-if="!hasCandidates" class="empty-state">Sopivia sijaisia ei ole. Vuoro jää ilman tekijää.</p>
        <ul class="candidate-list">
          <li v-for="candidate in candidates" :key="candidate.id">
            <div>
              <strong>{{ candidate.name }}</strong>
              <p v-if="candidate.eligible" class="eligible-text">Sopii vuoroon</p>
              <ul v-else class="reasons">
                <li v-for="reason in candidate.reasons" :key="reason">{{ reasonText[reason] }}</li>
              </ul>
            </div>
            <button
              v-if="candidate.eligible"
              class="button button-primary"
              type="button"
              :disabled="busy"
              :aria-label="`Nimeä sijainen, ${candidate.name}`"
              @click="assignCandidate(candidate)"
            >
              {{ busy ? 'Tallennetaan…' : 'Nimeä sijainen' }}
            </button>
          </li>
        </ul>
      </template>
    </template>
  </AppDialog>
</template>
