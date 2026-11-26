import { Component, computed, OnDestroy, OnInit } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatListModule, MatSelectionListChange } from '@angular/material/list';
import { Observable, of } from 'rxjs';
import { KlesFieldAbstract } from './field.abstract';
import { debounceTime, distinctUntilChanged, map, shareReplay, startWith, switchMap, takeUntil } from 'rxjs/operators';
import { KlesSelectionModel } from '../selection/selection-model';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatButtonModule } from '@angular/material/button';
import { ScrollingModule } from '@angular/cdk/scrolling';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { CommonModule } from '@angular/common';
import { KlesTransformPipe } from '../pipe/transform.pipe';
import { KlesComponentDirective } from '../directive/dynamic-component.directive';
import { MatOption } from '@angular/material/core';
import { KlesFocusTargetDirective } from '../directive/focus-target.directive';
import { injectKlesDynamicFormIntl } from '../dynamic-form-intl';
@Component({
    selector: 'kles-form-selection-list-search',
    template: `
        <div class="selection-list" [formGroup]="group">
            <mat-form-field [subscriptSizing]="field.subscriptSizing ?? 'fixed'" [appearance]="appearance()">
                @if (label()) {
                <mat-label>{{ label() }}</mat-label>
                }
                <input klesFocusTarget matInput [placeholder]="placeholder()" [formControl]="searchControl" />
                <button matSuffix matIconButton type="button" [attr.aria-label]="intl.clearSearch" [disabled]="disabled()" (click)="searchControl.reset(); $event.stopPropagation()">
                    <mat-icon>close</mat-icon>
                </button>
            </mat-form-field>

            <mat-selection-list [attr.id]="field.id" [multiple]="field.multiple" [ngClass]="ngClass()" [disabled]="disabled()" (selectionChange)="onSelectionChange($event)">
                @if(optionFiltered$ | async; as options){ @if(field.virtualScroll){
                <cdk-virtual-scroll-viewport [itemSize]="field.itemSize || 20" style="height:100%">
                    @if (!field.autocompleteComponent) {
                    <mat-list-option *cdkVirtualFor="let item of options; templateCacheSize: 0" [value]="item" [selected]="selection.isSelected(item)">
                        {{ (field.property ? item[field.property] : item) | klesTransform : field.pipeTransform }}
                    </mat-list-option>
                    } @else{
                    <mat-list-option *cdkVirtualFor="let item of options; templateCacheSize: 0" [value]="item" [selected]="selection.isSelected(item)">
                        <ng-container klesComponent [component]="field.autocompleteComponent" [value]="item" [field]="field"></ng-container>
                    </mat-list-option>
                    }
                </cdk-virtual-scroll-viewport>
                } @else{ @if (!field.autocompleteComponent) { @for (item of options; track item) {
                <mat-list-option [value]="item" [selected]="selection.isSelected(item)">
                    {{ (field.property ? item[field.property] : item) | klesTransform : field.pipeTransform }}
                </mat-list-option>
                } } @else { @for (item of options; track item) {
                <mat-list-option [value]="item" [selected]="selection.isSelected(item)">
                    <ng-container klesComponent [component]="field.autocompleteComponent" [value]="item" [field]="field"></ng-container>
                </mat-list-option>
                } } } }@else{
                <mat-spinner></mat-spinner>
                }
            </mat-selection-list>
        </div>
    `,
    styles: [
        `
            .selection-list {
                display: flex;
                flex-direction: column;
                gap: 5px;
            }
        `,
        `
            mat-selection-list {
                width: 100%;
                height: 250px;
                overflow: auto;
                flex-grow: 1;
            }
        `,
    ],
    standalone: true,
    imports: [CommonModule, ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatIconModule, MatButtonModule, MatProgressSpinnerModule, ScrollingModule, KlesTransformPipe, KlesComponentDirective, MatListModule, KlesFocusTargetDirective],
})
export class KlesFormSelectionListSearchComponent extends KlesFieldAbstract implements OnInit, OnDestroy {
    readonly intl = injectKlesDynamicFormIntl();
    selection!: KlesSelectionModel<any>;
    options$: Observable<any[]> = of([]);
    searchControl = new FormControl<string | null>('');

    optionFiltered$: Observable<any[]> = of([]);
    private readonly control = this.group.controls[this.field.name];
    private readonly controlStatus = toSignal(this.control.statusChanges, {
        initialValue: this.control.status,
    });
    readonly disabled = computed(() => {
        this.controlStatus();
        return this.control.disabled;
    });

    ngOnInit() {
        if (!this.field.subscriptSizing) {
            this.field.subscriptSizing = 'dynamic';
        }
        super.ngOnInit();

        this.selection = new KlesSelectionModel<any>(this.field.multiple || false, [], true, (o1: any, o2: any) => {
            if (this.field.property) {
                return o1?.[this.field.property] === o2?.[this.field.property];
            } else {
                return o1 === o2;
            }
        });

        if (this.field.value) {
            this.selection.select(Array.isArray(this.field.value) ? this.field.value : [this.field.value]);
        }

        if (this.field.options instanceof Observable) {
            this.options$ = this.field.options.pipe(shareReplay(1));
        }

        this.syncSearchDisabledState();
        this.control.statusChanges.pipe(takeUntil(this._onDestroy)).subscribe(() => this.syncSearchDisabledState());

        this.control.valueChanges.pipe(takeUntil(this._onDestroy)).subscribe((value) => {
            this.selection.setSelection(Array.isArray(value) ? value : [value], { emitEvent: false });
        });

        this.selection.changed.pipe(takeUntil(this._onDestroy)).subscribe((change) => {
            this.control.patchValue(change.source.selected);
            this.control.markAllAsTouched();
            this.control.markAsDirty();
        });

        this.optionFiltered$ = this.searchControl.valueChanges.pipe(
            takeUntil(this._onDestroy),
            startWith(''),
            debounceTime(this.field.debounceTime || 0),
            distinctUntilChanged(),
            map((value) => value?.toLowerCase()),
            switchMap((value) => {
                if (this.field.options instanceof Function) {
                    return this.field.options(value);
                } else {
                    return (this.field.options instanceof Observable ? this.options$ : of(this.field.options ?? [])).pipe(
                        map((options) => {
                            if (!value) {
                                return options;
                            }
                            return options.filter((option) => {
                                return (
                                    (!this.field.property && option?.toString().toLowerCase().includes(value)) ||
                                    (this.field.property && option?.[this.field.property]?.toString().toLowerCase().includes(value)) ||
                                    (this.field.searchKeys && this.field.searchKeys.some((key) => option?.[key].toString().toLowerCase().includes(value)))
                                );
                            });
                        }),
                    );
                }
            }),
        );
    }
    ngOnDestroy(): void {
        super.ngOnDestroy();
    }

    onSelectionChange(selection: MatSelectionListChange) {
        if (this.disabled()) {
            return;
        }

        selection.options.forEach((option) => {
            option.selected ? this.selection.select([option.value]) : this.selection.deselect([option.value]);
        });
    }

    private syncSearchDisabledState(): void {
        if (this.control.disabled && this.searchControl.enabled) {
            this.searchControl.disable({ emitEvent: false });
        } else if (this.control.enabled && this.searchControl.disabled) {
            this.searchControl.enable({ emitEvent: false });
        }
    }
}
