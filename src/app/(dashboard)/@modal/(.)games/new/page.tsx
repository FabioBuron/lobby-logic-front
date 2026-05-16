import Modal from '@/components/Modal'
import NewGameWizard from '@/components/NewGameWizard'

export default function NewGameModal() {
  return (
    <Modal>
      <NewGameWizard hideHeader />
    </Modal>
  )
}
