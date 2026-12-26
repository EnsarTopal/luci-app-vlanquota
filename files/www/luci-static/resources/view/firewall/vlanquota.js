'use strict';
'require view';
'require rpc';
'require ui';

const request = {
	list: rpc.declare({ object: 'vlanquota', method: 'list', reject: true }),
	status: rpc.declare({ object: 'vlanquota', method: 'status', params: [ 'network' ], reject: true }),
	add: rpc.declare({ object: 'vlanquota', method: 'add', params: [ 'network', 'value', 'unit' ], reject: true }),
	set: rpc.declare({ object: 'vlanquota', method: 'set', params: [ 'network', 'value', 'unit', 'enabled' ], reject: true }),
	reset: rpc.declare({ object: 'vlanquota', method: 'reset', params: [ 'network', 'confirmation' ], reject: true }),
	schedule: rpc.declare({ object: 'vlanquota', method: 'schedule', params: [ 'day' ], reject: true })
};

function requireSuccess(data) {
	if (!data || !data.ok)
		throw new Error(errorText(data && data.error));
	return data;
}

function errorText(code) {
	const messages = {
		invalid_day: _('Enter a whole day from 1 to 31.'),
		invalid_limit: _('Enter a positive whole number within the supported limit.'),
		invalid_device: _('The network must use a stable routed device.'),
		duplicate_device: _('This device already has a quota.'),
		incompatible_firewall: _('VLAN Quota requires firewall4 includes and disabled flow offloading.'),
		firewall_error: _('The firewall could not apply the quota rules.'),
		unverified_time: _('Wait for the router to synchronize its clock.'),
		invalid_state: _('The saved counter is missing or invalid.'),
		quota_unavailable: _('The quota service could not start.'),
		starting: _('Waiting for the quota service.'),
		storage_error: _('The router could not save the counter.')
	};
	return messages[code] || code || _('The router did not return a result.');
}

function amount(bytes) {
	if (bytes >= 1000000000)
		return (bytes / 1000000000).toFixed(2) + ' GB';
	return (bytes / 1000000).toFixed(2) + ' MB';
}

function action(title, fn) {
	return E('button', {
		'type': 'button',
		'class': 'btn cbi-button cbi-button-action',
		'click': ui.createHandlerFn(this, async function() {
			try {
				requireSuccess(await fn());
				window.location.reload();
			} catch (error) {
				ui.addNotification(null, E('p', {}, [ _('Request failed: %s').format(error.message) ]));
			}
		})
	}, [ title ]);
}

function limitFields(id, mb) {
	const unit = mb && mb % 1000 === 0 ? 'GB' : 'MB';
	const amountInput = E('input', { id, type: 'number', min: 1, step: 1, style: 'width:10ch;max-width:100%', value: mb ? (unit === 'GB' ? mb / 1000 : mb) : '' });
	const unitInput = E('select', { 'aria-label': _('Quota unit'), style: 'width:8ch;min-width:0;max-width:100%' }, [ 'MB', 'GB' ].map(value =>
		E('option', { value, selected: value === unit ? '' : null }, [ value ])));
	return { amountInput, unitInput };
}

function profileView(network, state, device) {
	const section = E('section', { class: 'cbi-section' }, [ E('h3', {}, [ network ]) ]);
	if (device)
		section.appendChild(E('p', {}, [ _('Device: %s').format(device) ]));
	if (!state.ok) {
		section.appendChild(E('p', {}, [ _('Counter unavailable: %s').format(errorText(state.error)) ]));
		return section;
	}
	const limit = Number(state.mb) * 1000000;
	const used = Number(state.used);
	const percentage = Math.min(100, 100 * used / limit);
	const enabled = E('input', { type: 'checkbox', checked: state.enabled === '1' ? '' : null });
	const fields = limitFields('limit-' + network, Number(state.mb));
	const states = { active: _('Active'), exhausted: _('Exhausted'), paused: _('Paused'), disabled: _('Disabled') };
	const date = state.savedAt ? new Date(Number(state.savedAt) * 1000).toLocaleString() : _('Unavailable');
	section.appendChild(E('p', {}, [ states[state.health] || state.health, ' · ', amount(used), ' / ', amount(limit) ]));
	section.appendChild(E('progress', { max: 100, value: percentage, 'aria-label': _('Usage'), style: 'width:100%' }, [ percentage.toFixed(1) + '%' ]));
	section.appendChild(E('p', {}, [ percentage.toFixed(1) + '% · ', _('Remaining: %s').format(state.enabled === '1' ? amount(Math.max(0, limit - used)) : _('Unlimited')) ]));
	section.appendChild(E('p', {}, [ _('Period: %s').format(state.period), ' · ', _('Next reset (router time): %s').format(state.next) ]));
	section.appendChild(E('p', {}, [ _('Last saved: %s').format(date), state.ntp ? '' : ' · ' + _('Waiting for verified time') ]));
	section.appendChild(E('p', {}, [ E('label', { for: 'limit-' + network }, [ _('Monthly limit') ]), ' ', fields.amountInput, ' ', fields.unitInput ]));
	section.appendChild(E('p', {}, [ E('label', {}, [ enabled, ' ', _('Enforce quota') ]) ]));
	section.appendChild(E('p', {}, [
		action(_('Save & Apply'), () => request.set(network, fields.amountInput.value, fields.unitInput.value, enabled.checked ? '1' : '0')),
		' ',
		E('button', { type: 'button', class: 'btn cbi-button cbi-button-remove', click: () => {
			ui.showModal(_('Reset quota counter'), [
				E('p', {}, [ _('Reset the current usage for %s?').format(network) ]),
				E('button', { type: 'button', class: 'btn', click: () => ui.hideModal() }, [ _('Cancel') ]),
				' ', action(_('Reset counter'), () => request.reset(network, 'confirm'))
			]);
		} }, [ _('Reset counter') ])
	]));
	return section;
}

return view.extend({
	async load() {
		const config = requireSuccess(await request.list());
		const states = await Promise.all(config.profiles.map(network => request.status(network).catch(error => ({ ok: false, error: error.message }))));
		return [ config, states ];
	},

	render([ config, states ]) {
		const page = E('div', {}, [ E('h2', {}, [ _('Network Quotas') ]) ]);
		const day = E('input', { id: 'quota-renewal-day', type: 'number', min: 1, max: 31, step: 1, style: 'width:8ch;max-width:100%', value: config.day });
		page.appendChild(E('section', { class: 'cbi-section' }, [
			E('p', {}, [ _('Internet uplink: %s').format(config.wan) ]),
			E('p', {}, [ E('label', { for: 'quota-renewal-day' }, [ _('Monthly renewal day') ]), ' ', day, ' ',
				action(_('Save renewal day'), () => request.schedule(day.value)) ])
		]));
		config.profiles.forEach((network, index) => page.appendChild(profileView(network, states[index], config.devices[network])));
		const available = config.networks.filter(network => !config.profiles.includes(network));
		if (available.length) {
			const network = E('select', { id: 'quota-network', style: 'max-width:100%' }, available.map(name =>
				E('option', { value: name }, [ name + ' · ' + config.devices[name] ])));
			const fields = limitFields('new-quota-limit');
			page.appendChild(E('section', { class: 'cbi-section' }, [
				E('h3', {}, [ _('Add network quota') ]),
				E('p', {}, [ E('label', { for: 'quota-network' }, [ _('Network') ]), ' ', network ]),
				E('p', {}, [ E('label', { for: 'new-quota-limit' }, [ _('Monthly limit') ]), ' ', fields.amountInput, ' ', fields.unitInput ]),
				action(_('Add quota'), () => request.add(network.value, fields.amountInput.value, fields.unitInput.value))
			]));
		}
		return page;
	},

	handleSaveApply: null, handleSave: null, handleReset: null
});
