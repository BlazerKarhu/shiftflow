<script setup lang="ts">
import { computed } from 'vue'
import type { DemoSnapshot } from '../../../shared/types/demo-api.ts'
import { createClock } from '../services/format'

const props = defineProps<{
  shifts: DemoSnapshot['shifts']
  employees: DemoSnapshot['employees']
  timeZone: string
  open: boolean
  disabled?: boolean
}>()
defineEmits<{ replace: [shift: DemoSnapshot['shifts'][number]] }>()

const employeeNames = computed(() => new Map(props.employees.map(({ id, name }) => [id, name])))
const formatTime = computed(() => createClock(props.timeZone))
</script>

<template>
  <p v-if="shifts.length === 0" class="empty-state">
    {{ open ? 'Kaikkiin vuoroihin on nimetty työntekijä.' : 'Päivälle ei ole miehitettyjä vuoroja.' }}
  </p>
  <ul v-else class="shift-list">
    <li v-for="shift in shifts" :key="shift.id" class="shift-row">
      <div class="shift-time">
        <time :datetime="new Date(shift.startsAt).toISOString()">{{ formatTime(shift.startsAt) }}</time>–<time :datetime="new Date(shift.endsAt).toISOString()">{{ formatTime(shift.endsAt) }}</time>
      </div>
      <div class="shift-location">
        <h3>{{ shift.customer.location }}</h3>
        <p>{{ shift.customer.name }}</p>
      </div>
      <button
        v-if="shift.employeeId === null"
        class="button button-secondary"
        type="button"
        :aria-label="`Etsi sijainen, ${shift.customer.location}, kello ${formatTime(shift.startsAt)}`"
        :disabled="disabled"
        @click="$emit('replace', shift)"
      >
        Etsi sijainen
      </button>
      <span v-else class="assignee">{{ employeeNames.get(shift.employeeId) }}</span>
    </li>
  </ul>
</template>
