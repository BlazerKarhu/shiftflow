<script setup lang="ts">
import { useId, useTemplateRef } from 'vue'

defineProps<{ title: string; busy?: boolean }>()
defineEmits<{ close: [] }>()
const element = useTemplateRef('element')
const titleId = useId()

defineExpose({
  open: () => element.value?.showModal(),
  close: () => element.value?.close(),
})
</script>

<template>
  <dialog
    ref="element"
    class="app-dialog"
    :aria-labelledby="titleId"
    @cancel="busy && $event.preventDefault()"
    @close="$emit('close')"
  >
    <header class="dialog-header">
      <h2 :id="titleId">{{ title }}</h2>
      <button class="button button-secondary" type="button" :disabled="busy" autofocus @click="element?.close()">
        Sulje
      </button>
    </header>
    <slot />
  </dialog>
</template>
