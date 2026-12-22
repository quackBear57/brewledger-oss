import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';
import VesselsList from '../../views/VesselsList.vue';
import { VesselRepository } from '../../repositories/VesselRepository';
import { LocationRepository } from '../../repositories/LocationRepository';
import { BatchRepository } from '../../repositories/BatchRepository';
import { BatchLocationRepository } from '../../repositories/BatchLocationRepository';
import { BatchVolumeSnapshotRepository } from '../../repositories/BatchVolumeSnapshotRepository';
import { SyncService } from '../../services/SyncService';

vi.mock('../../repositories/VesselRepository', () => ({
  VesselRepository: {
    getAll: vi.fn(),
    update: vi.fn()
  }
}));
vi.mock('../../repositories/LocationRepository', () => ({
  LocationRepository: {
    getAll: vi.fn()
  }
}));
vi.mock('../../repositories/BatchRepository', () => ({
  BatchRepository: {
    getAll: vi.fn()
  }
}));
vi.mock('../../repositories/BatchLocationRepository', () => ({
  BatchLocationRepository: {
    getByBatchIds: vi.fn()
  }
}));
vi.mock('../../repositories/BatchVolumeSnapshotRepository', () => ({
  BatchVolumeSnapshotRepository: {
    getByBatchLocationId: vi.fn()
  }
}));
vi.mock('../../services/SyncService', () => ({
  SyncService: {
    sync: vi.fn()
  }
}));

describe('VesselsList', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    VesselRepository.getAll.mockResolvedValue([
      { id: 'v1', name: 'FV-01', type: 'FERMENTER', capacity: 100, location_id: 'l1' }
    ]);
    LocationRepository.getAll.mockResolvedValue([{ id: 'l1', name: 'Cellar' }]);
    BatchRepository.getAll.mockResolvedValue([]);
    BatchLocationRepository.getByBatchIds.mockResolvedValue([]);
    SyncService.sync.mockResolvedValue();
  });

  it('edits a vessel name, type, and capacity', async () => {
    const wrapper = mount(VesselsList, {
      global: {
        stubs: {
          RouterLink: { template: '<a><slot /></a>' }
        }
      }
    });
    await new Promise(process.nextTick);
    await wrapper.vm.$nextTick();

    const editButton = wrapper.findAll('button').find((button) => button.text() === 'Edit');
    await editButton.trigger('click');

    const textInput = wrapper.get('input[type="text"]');
    const typeInput = wrapper.get('select');
    const capacityInput = wrapper.get('input[type="number"]');
    expect((textInput.element).value).toBe('FV-01');
    expect((typeInput.element).value).toBe('FERMENTER');
    expect((capacityInput.element).value).toBe('100');

    await textInput.setValue('FV-02');
    await typeInput.setValue('UNITANK');
    await capacityInput.setValue('120');
    await wrapper.get('form').trigger('submit');

    expect(VesselRepository.update).toHaveBeenCalledWith('v1', expect.objectContaining({
      name: 'FV-02',
      type: 'UNITANK',
      capacity: 120
    }));
  });
});
