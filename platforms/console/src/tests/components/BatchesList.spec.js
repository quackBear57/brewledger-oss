import { beforeEach, describe, it, expect, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import BatchesList from '../../views/BatchesList.vue';
import { BatchRepository } from '../../repositories/BatchRepository';
import { VesselRepository } from '../../repositories/VesselRepository';
import { BatchLocationRepository } from '../../repositories/BatchLocationRepository';
import { LedgerRepository } from '../../repositories/LedgerRepository';
import { SyncService } from '../../services/SyncService';

// Mock Repositories
vi.mock('../../repositories/BatchRepository', () => ({
  BatchRepository: {
    getAll: vi.fn(),
    delete: vi.fn()
  }
}));
vi.mock('../../repositories/BatchLocationRepository', () => ({
  BatchLocationRepository: { getByBatchIds: vi.fn().mockResolvedValue([]) }
}));
vi.mock('../../repositories/LedgerRepository', () => ({
  LedgerRepository: { getProductionCompleteBatchIds: vi.fn().mockResolvedValue([]) }
}));
vi.mock('../../services/SyncService', () => ({
  SyncService: { sync: vi.fn().mockResolvedValue() }
}));
vi.mock('../../repositories/VesselRepository', () => ({
  VesselRepository: {
    getAll: vi.fn()
  }
}));

describe('BatchesList', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    BatchLocationRepository.getByBatchIds.mockResolvedValue([]);
    LedgerRepository.getProductionCompleteBatchIds.mockResolvedValue([]);
    SyncService.sync.mockResolvedValue();
  });

  it('should render a list of batches', async () => {
    BatchRepository.getAll.mockResolvedValue([
      { id: 'b1', name: 'Batch 1', status: 'BREWED', batch_date: '2023-01-01', planned_volume: 10, planned_volume_unit: 'Gallons' },
      { id: 'b2', name: 'Batch 2', status: 'PLANNED', batch_date: '2023-01-02' }
    ]);
    VesselRepository.getAll.mockResolvedValue([]);

    const wrapper = mount(BatchesList, {
      global: {
        stubs: {
          RouterLink: { template: '<a><slot /></a>' }
        }
      }
    });

    // Wait for onMounted
    await new Promise(process.nextTick);
    await wrapper.vm.$nextTick();

    expect(wrapper.text()).toContain('Batch 1');
    expect(wrapper.text()).toContain('Batch 2');
    expect(wrapper.text()).toContain('BREWED');
    expect(wrapper.findAll('button').some(button => button.text() === 'Delete batch')).toBe(true);
  });

  it('should ask for confirmation before deleting a batch', async () => {
    BatchRepository.getAll
      .mockResolvedValueOnce([{ id: 'b1', name: 'Batch 1', status: 'PLANNED', batch_date: '2023-01-01' }])
      .mockResolvedValueOnce([]);
    BatchRepository.delete.mockResolvedValue();
    VesselRepository.getAll.mockResolvedValue([]);
    BatchLocationRepository.getByBatchIds.mockResolvedValue([]);
    LedgerRepository.getProductionCompleteBatchIds.mockResolvedValue([]);

    const wrapper = mount(BatchesList, {
      global: {
        stubs: {
          RouterLink: { template: '<a><slot /></a>' }
        }
      }
    });

    await new Promise(process.nextTick);
    await wrapper.vm.$nextTick();
    await wrapper.find('button[aria-label="Delete Batch 1"]').trigger('click');
    expect(wrapper.get('[role="dialog"]').text()).toContain('Delete "Batch 1"');
    expect(BatchRepository.delete).not.toHaveBeenCalled();

    await wrapper.find('[role="dialog"] button:last-child').trigger('click');
    await vi.waitFor(() => expect(BatchRepository.delete).toHaveBeenCalledWith('b1'));
    expect(SyncService.sync).toHaveBeenCalledOnce();
    expect(BatchRepository.getAll).toHaveBeenCalledTimes(2);
    await vi.waitFor(() => expect(wrapper.text()).toContain('No batches'));
  });

  it('should handle empty state', async () => {
    BatchRepository.getAll.mockResolvedValue([]);
    VesselRepository.getAll.mockResolvedValue([]);

    const wrapper = mount(BatchesList, {
        global: {
          stubs: {
            RouterLink: { template: '<a><slot /></a>' }
          }
        }
      });

    await new Promise(process.nextTick);
    await wrapper.vm.$nextTick();

    expect(wrapper.text()).toContain('No batches');
  });
});
