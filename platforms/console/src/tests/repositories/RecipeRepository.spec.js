import { describe, it, expect, beforeEach, vi } from 'vitest';
import { RecipeRepository } from '../../repositories/RecipeRepository';
import { db } from '../../db';
import { AuthService } from '../../services/AuthService';
import { reactive } from 'vue';

vi.mock('../../services/AuthService', () => ({
  AuthService: {
    getSession: vi.fn()
  }
}));

describe('RecipeRepository', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    vi.clearAllMocks();
    
    vi.mocked(AuthService.getSession).mockResolvedValue({
      orgId: 'test-org',
      token: 'test-token'
    });
  });

  it('should create a recipe with items', async () => {
    const recipeData = {
      name: 'IPA',
      style: 'West Coast',
      pre_boil_volume: 12,
      target_og: 1.05,
      target_fg: 1.01,
      target_abv: 5.2,
      steps: 'Mash at 67 C\nBoil for 60 minutes'
    };
    const itemsData = [
      { item_id: 'malt-1', quantity: 5, unit: 'kg' },
      { item_id: 'hops-1', quantity: 100, unit: 'g', addition_time: '60 min boil' },
      { item_id: 'hops-1', quantity: 50, unit: 'g', addition_time: 'Dry hop' }
    ];

    const { recipe, items } = await RecipeRepository.create(recipeData, itemsData);
    
    expect(recipe.id).toBeDefined();
    expect(recipe.name).toBe('IPA');
    expect(recipe.style).toBe('West Coast');
    expect(recipe.pre_boil_volume).toBe(12);
    expect(recipe.target_og).toBe(1.05);
    expect(recipe.target_fg).toBe(1.01);
    expect(recipe.target_abv).toBe(5.2);
    expect(recipe.steps).toContain('Mash at 67 C');
    expect(items).toHaveLength(3);
    expect(items[0].recipe_id).toBe(recipe.id);
    expect(items[1].addition_time).toBe('60 min boil');
    expect(items[2].addition_time).toBe('Dry hop');
  });

  it('should retrieve recipe items', async () => {
    const { recipe } = await RecipeRepository.create({ name: 'Stout' }, [
      { item_id: 'barley', quantity: 10, unit: 'kg' }
    ]);
    
    const items = await RecipeRepository.getItems(recipe.id);
    expect(items).toHaveLength(1);
    expect(items[0].item_id).toBe('barley');
  });

  it('should update recipe and replace items', async () => {
    // 1. Create
    const { recipe } = await RecipeRepository.create({ name: 'Pale Ale' }, [
      { item_id: 'old-malt', quantity: 1, unit: 'kg' }
    ]);
    
    // 2. Update
    const newItems = [{ item_id: 'new-malt', quantity: 2, unit: 'kg', addition_time: 'Mash' }];
    await RecipeRepository.update(recipe.id, { name: 'Pale Ale V2' }, newItems);
    
    // 3. Verify Recipe Updated
    const updatedRecipe = await RecipeRepository.getById(recipe.id);
    expect(updatedRecipe.name).toBe('Pale Ale V2');
    
    // 4. Verify Items Replaced
    // The "old-malt" should be soft deleted
    const allItems = await db.recipe_items.where('recipe_id').equals(recipe.id).toArray();
    const activeItems = await RecipeRepository.getItems(recipe.id);
    
    expect(activeItems).toHaveLength(1);
    expect(activeItems[0].item_id).toBe('new-malt');
    expect(activeItems[0].addition_time).toBe('Mash');
    
    // Check total items (1 soft deleted + 1 new)
    expect(allItems).toHaveLength(2);
    const deletedItem = allItems.find(i => i.item_id === 'old-malt');
    expect(deletedItem.deleted_at).toBeDefined();
  });

  it('returns ingredients in the order they were saved', async () => {
    const times = ['Mash', '', '10 min', 'Dry hop', '5 min'];
    const { recipe } = await RecipeRepository.create({ name: 'IPA' }, times
      .map(addition_time => ({ item_id: 'x', quantity: 1, unit: 'g', addition_time })));
    const saved = async () => (await RecipeRepository.getItems(recipe.id)).map(i => i.addition_time);
    expect(await saved()).toEqual(times);

    await RecipeRepository.update(recipe.id, {}, (await RecipeRepository.getItems(recipe.id)).reverse());
    expect(await saved()).toEqual([...times].reverse());
  });

  it('goes by addition time for recipes saved without an order', async () => {
    await db.recipe_items.bulkAdd(['Mash', '', '10 min', 'dry hop', '5 min']
      .map((addition_time, i) => ({ id: `old-${i}`, recipe_id: 'old', org_id: 'test-org', addition_time })));
    expect((await RecipeRepository.getItems('old')).map(i => i.addition_time)).toEqual(['5 min', '10 min', 'dry hop', 'Mash', '']);
  });

  it('should persist reactive recipe steps as plain data', async () => {
    const { recipe } = await RecipeRepository.create({ name: 'Pale Ale' }, []);
    const steps = reactive(['Mash', 'Boil']);

    await RecipeRepository.update(recipe.id, { steps }, []);

    const updatedRecipe = await RecipeRepository.getById(recipe.id);
    expect(updatedRecipe.steps).toEqual(['Mash', 'Boil']);
  });

  it('should soft delete recipe and its items', async () => {
    const { recipe } = await RecipeRepository.create({ name: 'Lager' }, [
      { item_id: 'corn', quantity: 5, unit: 'kg' }
    ]);
    
    await RecipeRepository.delete(recipe.id);
    
    const deletedRecipe = await RecipeRepository.getById(recipe.id);
    expect(deletedRecipe.deleted_at).toBeDefined();
    
    const items = await db.recipe_items.where('recipe_id').equals(recipe.id).toArray();
    expect(items[0].deleted_at).toBeDefined();
  });
});
