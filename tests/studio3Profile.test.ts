import { describe, expect, it } from 'vitest';
import { createProject, profile } from '../app/studio3/project';
import { emptyWorkshop } from '../app/studio3/production/materials';
import {
  encodeProfile, parseProfile, mergeFavorites, profileFormat, type Portable, type PhotoCard
} from '../app/studio3/profile/file';

const sample = (): Portable => ({
  format: profileFormat,
  workshop: { material:profile.id, data: {...emptyWorkshop(), samples: {SS6: {diameter: 2.54, notes:'Min flock'}}}},
  favorites: ['library:heart', 'library:heart'],
  style: {version:1, count:2, palette:['#CCBB44'], detail:0.8, contrast:0.4, density:0.3, words:'injected'},
  projects: [createProject()],
});
const reference:PhotoCard = {
  file:'data:image/png;base64,aXQ=', name:'Sky', group:'Mina', tags:['tone'], favorite:false, prompt:'My prompt',
};

describe('portable Studio 3 profile', () => {
  it('transfers editable projects, material calibration and validated style with no database keys', () => {
    const before=sample();
    const copy=parseProfile(encodeProfile(before));
    expect(copy.projects).toEqual(before.projects);
    expect(copy.workshop).toEqual(before.workshop);
    expect(copy.favorites).toEqual(['library:heart']);
    expect(copy.style?.palette).toEqual(['#ccbb44']);
    expect(copy.style?.words).not.toEqual('injected');
    expect(copy.references).toBeUndefined();
    expect(mergeFavorites(['x','y'],['x','z'])).toEqual(['x','y','z']);
  });
  it('supports private references only as an optional section, ignoring foreign IDs', () => {
    const raw=JSON.stringify({format:profileFormat,references:[{...reference,id:'replace',thumbnail:'https://elsewhere'}]});
    expect(parseProfile(raw)).toEqual({format:profileFormat,references:[reference]});
    for(const file of ['https://remote/x.jpg','data:image/svg+xml;base64,aXQ=','data:image/png;base64,aXQ==']) {
      expect(()=>parseProfile(JSON.stringify({format:profileFormat,references:[{...reference,file}]}))).toThrow();
    }
  });
  it('refuses the entire profile when a section is malformed or incompatible', () => {
    for(const bad of [
      {format:'other'},
      {favorites:[3]},
      {style:{version:2}},
      {workshop:{material:'other',data:emptyWorkshop()}},
      {workshop:{material:profile.id,data:{...emptyWorkshop(),samples:{SS6:{diameter:7}}}}},
      {projects:[createProject(),{format:'studio3.1'}]},
      {references:[{...reference, tags:[[]]}]},
      {references:Array(301).fill(reference)},
    ]) expect(()=>parseProfile(JSON.stringify({...sample(),...bad}))).toThrow();
    expect(()=>parseProfile(JSON.stringify({format:profileFormat,foreign:'foo'}))).toThrow();
    expect(()=>encodeProfile({format:profileFormat})).toThrow();
  });
});
