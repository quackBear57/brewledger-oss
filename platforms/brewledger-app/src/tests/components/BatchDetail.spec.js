import { describe, it, expect, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import BatchDetail from '../../views/BatchDetail.vue';
import { BatchRepository } from '../../repositories/BatchRepository';
import { BatchMilestoneRepository } from '../../repositories/BatchMilestoneRepository';
import { VesselRepository } from '../../repositories/VesselRepository';
import { useRoute } from 'vue-router';

// Mock Repositories
vi.mock('../../repositories/BatchRepository');
vi.mock('../../repositories/BatchMilestoneRepository');
vi.mock('../../repositories/VesselRepository');
vi.mock('../../repositories/BatchAdditionRepository', () => ({ BatchAdditionRepository: { getByBatchId: vi.fn().mockResolvedValue([]) } }));
vi.mock('../../repositories/BatchReadingRepository', () => ({ BatchReadingRepository: { getByBatchId: vi.fn().mockResolvedValue([]) } }));
vi.mock('../../repositories/PackagingRunRepository', () => ({ PackagingRunRepository: { getByBatchId: vi.fn().mockResolvedValue([]) } }));
vi.mock('../../repositories/ItemRepository', () => ({ ItemRepository: { getAll: vi.fn().mockResolvedValue([]) } }));
vi.mock('../../repositories/LocationRepository', () => ({ LocationRepository: { getAll: vi.fn().mockResolvedValue([]) } }));
vi.mock('../../repositories/CategoryRepository', () => ({ CategoryRepository: { getAll: vi.fn().mockResolvedValue([]) } }));
vi.mock('../../services/SyncService', () => ({ SyncService: { sync: vi.fn() } }));

// Mock Vue Router
vi.mock('vue-router', () => ({
  useRoute: vi.fn(),
  useRouter: () => ({ push: vi.fn() })
}));

describe('BatchDetail', () => {
  it('should render batch details and milestones', async () => {
    const definitions = [
      { id: 'KNOCKOUT', label: 'Knocked Out', sort_order: 0 },
      { id: 'PITCHED', label: 'Pitched', sort_order: 1 }
    ];
    useRoute.mockReturnValue({ params: { id: 'b1' } });
    
    BatchRepository.getById.mockResolvedValue({
      id: 'b1', name: 'Test Batch', status: 'BREWED', batch_date: '2023-01-01',
      milestone_definitions: definitions
    });
    
    VesselRepository.getAll.mockResolvedValue([{ id: 'v1', name: 'FV-1' }]);
    
    BatchMilestoneRepository.getDefinitionsForBatch.mockReturnValue(definitions);
    BatchMilestoneRepository.getByBatchId.mockResolvedValue([
      { id: 'm1', milestone_definition_id: 'KNOCKOUT', completed: true, occurred_at: '2023-01-01T10:00:00Z' }
    ]);

    const wrapper = mount(BatchDetail, {
      global: {
        stubs: {
          ModalDialog: true
        }
      }
    });

    // Wait for loadData
    await vi.waitFor(() => expect(wrapper.text()).not.toContain('Loading...'));

    expect(wrapper.text()).toContain('Test Batch');
    expect(wrapper.text()).toContain('Knocked Out');
    
    // Check if milestone is checked (visual check logic might be complex in unit test without full dom, 
    // but we can check if classes are applied or logic holds)
    // The component uses `isMilestoneCompleted`
    expect(wrapper.vm.isMilestoneCompleted('KNOCKOUT')).toBe(true);
    expect(wrapper.vm.isMilestoneCompleted('PITCHED')).toBeFalsy();
  });
});
