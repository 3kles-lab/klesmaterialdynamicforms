import { Clipboard } from '@angular/cdk/clipboard';
import { OverlayContainer } from '@angular/cdk/overlay';
import { Type } from '@angular/core';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';

import { KlesDynamicFormIntl } from '../dynamic-form-intl';
import { EnumType } from '../enums/type.enum';
import { IKlesFieldConfig } from '../interfaces/field.config.interface';
import { FIELD, GROUP, SIBLING_FIELDS } from '../token';
import { KlesFormImageUploadComponent } from './image-upload.component';
import { KlesFormInputClearableComponent } from './input.clearable.component';
import { KlesFormSelectionListSearchComponent } from './selection-list.search.component';
import { KlesFormClearComponent } from './subfields/clear.component';
import { KlesFormCopyComponent } from './subfields/copy.component';

describe('Dynamic Forms runtime translations', () => {
    let intl: KlesDynamicFormIntl;
    let control: FormControl<string | null>;

    beforeEach(() => {
        intl = new KlesDynamicFormIntl();
        control = new FormControl('value');
    });

    function render<T>(component: Type<T>, field: Partial<IKlesFieldConfig> = {}) {
        TestBed.configureTestingModule({
            imports: [NoopAnimationsModule],
            providers: [
                { provide: KlesDynamicFormIntl, useValue: intl },
                { provide: Clipboard, useValue: { copy: jasmine.createSpy('copy').and.returnValue(true) } },
                { provide: FIELD, useValue: { name: 'field', type: EnumType.input, ...field } },
                { provide: GROUP, useValue: new FormGroup({ field: control }) },
                { provide: SIBLING_FIELDS, useValue: [] },
            ],
            teardown: { destroyAfterEach: true },
        });
        const fixture = TestBed.createComponent(component);
        fixture.autoDetectChanges();
        return fixture;
    }

    it('translates an open copy confirmation and uses the new language on the next click', fakeAsync(() => {
        const fixture = render(KlesFormCopyComponent);
        const overlay = TestBed.inject(OverlayContainer).getContainerElement();
        const tooltipText = () => overlay.querySelector('.mat-mdc-tooltip')?.textContent?.trim();
        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;

        button.click();
        tick();
        expect(tooltipText()).toBe('Copied value');

        intl.copy = 'Valeur copiée';
        intl.changes.next();
        tick();
        expect(tooltipText()).toBe('Valeur copiée');

        tick(1000);
        button.click();
        tick();
        expect(tooltipText()).toBe('Valeur copiée');
        expect(TestBed.inject(Clipboard).copy).toHaveBeenCalledWith('value');
        tick(1000);
    }));

    const imageErrors = [
        { mimeType: 'text/plain', error: 'imageFileType', label: 'imageUploadInvalidType' },
        { mimeType: 'image/png', error: 'imageFileSize', label: 'imageUploadMaxSize' },
    ] as const;

    for (const { mimeType, error, label } of imageErrors) {
        it(`translates a displayed ${error} alert without changing the rejected file's validation error`, async () => {
            control.setValue(null);
            const english = intl[label];
            const fixture = render(KlesFormImageUploadComponent, { imageUploadOptions: { maxFileSize: 2 } });
            const file = new File(['large'], 'avatar', { type: mimeType });
            await fixture.componentInstance.selectFile({ target: { files: { item: () => file } } } as unknown as Event);
            await fixture.whenStable();
            const alert = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement;
            expect(alert.textContent?.trim()).toBe(english);

            intl[label] = 'Message en français';
            intl.changes.next();
            await fixture.whenStable();
            expect(alert.textContent?.trim()).toBe('Message en français');
            expect(control.hasError(error)).toBeTrue();
        });
    }

    it('preserves custom image messages and clears the active error on deletion', async () => {
        control.setValue(null);
        const fixture = render(KlesFormImageUploadComponent, { imageUploadOptions: { invalidTypeMessage: 'JPEG only' } });
        const file = new File(['text'], 'avatar.txt', { type: 'text/plain' });
        await fixture.componentInstance.selectFile({ target: { files: { item: () => file } } } as unknown as Event);
        intl.imageUploadInvalidType = 'Format d’image non pris en charge.';
        intl.changes.next();
        await fixture.whenStable();
        expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent.trim()).toBe('JPEG only');

        fixture.componentInstance.deleteImage();
        intl.changes.next();
        await fixture.whenStable();
        expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
        expect(control.hasError('imageFileType')).toBeFalse();
    });

    const clearButtons: { component: Type<unknown>; label: 'clear' | 'clearSearch' }[] = [
        { component: KlesFormClearComponent, label: 'clear' },
        { component: KlesFormInputClearableComponent, label: 'clear' },
        { component: KlesFormSelectionListSearchComponent, label: 'clearSearch' },
    ];

    for (const { component, label } of clearButtons) {
        it(`renders and translates the clear button in ${component.name}`, async () => {
            const fixture = render(component);
            const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
            expect(button.getAttribute('aria-label')).toBe('Clear');

            intl.clear = 'Effacer';
            intl.clearSearch = 'Effacer la recherche';
            intl.changes.next();
            await fixture.whenStable();
            expect(button.getAttribute('aria-label')).toBe(intl[label]);

            if (fixture.componentInstance instanceof KlesFormSelectionListSearchComponent) {
                fixture.componentInstance.searchControl.setValue('term');
                button.click();
                expect(fixture.componentInstance.searchControl.value).toBeNull();
                expect(control.value).toBe('value');
            } else {
                button.click();
                expect(control.value).toBeNull();
            }
        });
    }
});
