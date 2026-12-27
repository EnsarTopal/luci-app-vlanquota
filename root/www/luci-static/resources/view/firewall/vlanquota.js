// SPDX-License-Identifier: GPL-2.0-or-later
'use strict';
'require view';
'require rpc';
'require ui';

const request = {
	dns: rpc.declare({ object: 'vlanquota', method: 'dns', params: [ 'network' ], reject: true }),
	dnsChange: rpc.declare({ object: 'vlanquota', method: 'dnsChange', params: [ 'network', 'operation', 'servers' ], reject: true }),
	list: rpc.declare({ object: 'vlanquota', method: 'list', reject: true }),
	status: rpc.declare({ object: 'vlanquota', method: 'status', params: [ 'network' ], reject: true }),
	add: rpc.declare({ object: 'vlanquota', method: 'add', params: [ 'network', 'value', 'unit' ], reject: true }),
	set: rpc.declare({ object: 'vlanquota', method: 'set', params: [ 'network', 'value', 'unit', 'enabled' ], reject: true }),
	reset: rpc.declare({ object: 'vlanquota', method: 'reset', params: [ 'network', 'confirmation' ], reject: true }),
	schedule: rpc.declare({ object: 'vlanquota', method: 'schedule', params: [ 'day' ], reject: true }),
	setup: rpc.declare({ object: 'vlanquota', method: 'setup', params: [ 'network', 'day' ], reject: true })
};

function requireSuccess(data) {
	if (!data || !data.ok)
		throw new Error(errorText(data && data.error));
	return data;
}

function errorText(code) {
	const messages = {
		dns_restore_blocked: _('Router DNS is blocked. The backup has no external DNS option or includes a router address. Keep external DNS or disable enforcement and explicitly allow router DNS before restoring.'),
		invalid_profile: _('The profile is invalid or already exists.'),
		unknown_profile: _('The quota profile could not be found.'),
		invalid_counter: _('The live traffic counter is unavailable or inconsistent.'),
		invalid_input: _('Check the limit and enforcement setting.'),
		invalid_action: _('Unsupported operation.'),
		invalid_legacy_state: _('The old quota file is invalid.'),
		confirmation_required: _('Confirm the counter reset.'),
		backend_error: _('The quota command returned no data. Check the system log.'),
		invalid_day: _('Enter a whole day from 1 to 31.'),
		invalid_settings: _('Choose an uplink and enter a whole renewal day from 1 to 31.'),
		settings_in_use: _('The uplink is already in use by quota profiles.'),
		missing_default_route: _('The selected network has no default route. Check its Internet connection.'),
		invalid_dns: _('Enter one or two IPv4 addresses separated by a comma. Router addresses are excluded.'),
		dns_enforced: _('Disable enforcement and save the quota before allowing router DNS.'),
		dns_manual: _('Configure DNS manually for this network.'),
		dns_tools: _('The router needs timeout and nslookup for this test.'),
		dns_failed: _('At least one server failed to resolve openwrt.org from the router.'),
		dns_changed: _('DHCP DNS changed outside VLAN Quota. Review the DHCP settings before restoring.'),
		dns_pending: _('Apply or discard pending DHCP changes first.'),
		dns_reload: _('DNS update failed. The previous DHCP settings were restored.'),
		dns_recovery: _('Check DHCP settings and dnsmasq. Automatic recovery failed.'),
		dns_required: _('Confirm that clients can use external DNS.'),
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

function action(title, fn, success = () => window.location.reload()) {
	return E('button', {
		'type': 'button',
		'class': 'btn cbi-button cbi-button-action',
		'click': ui.createHandlerFn(this, async function() {
			try {
				const result = await fn();
				if (result === false) return;
				requireSuccess(result);
				success();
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

function button(title, click, style = '') {
	return E('button', { type: 'button', class: 'btn cbi-button ' + style, click }, [ title ]);
}

function dnsPanel(network, state, invalidate) {
	const panel = E('div', { style: 'overflow-wrap:anywhere' });
	const message = E('p', { role: 'status' });
	const choices = [
		[ '', _('Manual settings') ],
		[ '1.1.1.1,1.0.0.1', 'Cloudflare' ],
		[ '8.8.8.8,8.8.4.4', 'Google' ],
		[ '9.9.9.9,149.112.112.112', 'Quad9' ],
		[ 'custom', _('Custom IPv4') ]
	];
	const provider = E('select', { 'aria-label': _('DNS provider'), style: 'max-width:100%' },
		choices.map(([ value, name ]) => E('option', { value }, [ name ])));
	const custom = E('input', { type: 'text', placeholder: '1.1.1.1,9.9.9.9', maxlength: 31,
		'aria-label': _('DNS servers'), style: 'max-width:100%' });
	const controls = E('div', {});
	const servers = () => provider.value === 'custom' ? custom.value.trim() : provider.value;

	async function load(note = '') {
		panel.replaceChildren(E('h4', {}, [ _('DNS management') ]), message);
		message.textContent = _('Checking DHCP settings...');
		try {
			const info = requireSuccess(await request.dns(network));
			const summary = info.servers ? _('DHCP DNS: %s').format(info.servers) :
				_('External DNS could not be verified. Clients using router DNS may lose name resolution.');
			panel.append(E('p', {}, [ summary ]));
			if (info.available) {
				panel.append(provider, controls);
				provider.value = '';
				controls.replaceChildren();
				provider.onchange = () => {
					controls.replaceChildren();
					if (!provider.value) return;
					controls.append(E('p', {}, [ provider.value === 'custom' ? custom : provider.value ]),
						button(_('Test DNS'), () => change('test')), ' ',
						button(_('Apply DHCP DNS'), () => change('apply'), 'cbi-button-action'));
				};
				if (info.saved)
					panel.append(button(_('Restore previous DNS'), () => change('restore')));
			} else {
				panel.append(E('p', {}, [ errorText('dns_manual') ]));
			}
			if (state && state.enabled === '0')
				panel.append(button(info.blocked ? _('Allow router DNS') : _('Block router DNS'),
					() => change(info.blocked ? 'allow' : 'block')));
			panel.append(message);
			message.textContent = note;
		} catch (error) {
			message.textContent = error.message;
		}
	}

	async function change(operation) {
		const values = [ 'apply', 'test' ].includes(operation) ? servers() : '';
		const confirmations = {
			apply: _('Set DHCP option 6 to %s on %s and reload dnsmasq?').format(values, network),
			restore: _('Restore the original DHCP DNS settings on %s? Clients using router DNS need the proxy to be allowed.').format(network),
			allow: _('Remove the quota DNS block on %s until enforcement resumes? Firewall zone rules still apply.').format(network),
			block: _('Block router DNS on %s? Clients will need external DNS.').format(network)
		};
		if (operation !== 'test' && !window.confirm(confirmations[operation])) return;
		if (invalidate && operation !== 'test') invalidate();
		panel.inert = true;
		message.textContent = _('Checking DNS...');
		try {
			requireSuccess(await request.dnsChange(network, operation, values));
			if (operation === 'test')
				message.textContent = _('The router resolved openwrt.org using the selected servers.');
			else
				await load((operation === 'apply' || operation === 'restore') ? _('DHCP updated. Renew client leases and verify DNS before enabling the quota.') : _('Router DNS policy updated.'));
		} catch (error) {
			message.textContent = error.message;
		} finally {
			panel.inert = false;
		}
	}
	load();
	return panel;
}

function editQuota(network, state) {
	const enabled = E('input', { type: 'checkbox' });
	enabled.checked = state.enabled === '1';
	const fields = limitFields('limit-' + network, Number(state.mb));
	const date = state.savedAt ? new Date(Number(state.savedAt) * 1000).toLocaleString() : _('Unavailable');
	ui.showModal(_('Quota for %s').format(network), [
		E('p', {}, [ _('Period: %s').format(state.period) ]),
		E('p', {}, [ _('Next reset (router time): %s').format(state.next) ]),
		E('p', {}, [ _('Last saved: %s').format(date) ]),
		state.ntp ? '' : E('p', {}, [ _('Waiting for verified time') ]),
		E('p', {}, [ E('label', { for: 'limit-' + network }, [ _('Monthly limit') ]), ' ', fields.amountInput, ' ', fields.unitInput ]),
		E('p', {}, [ E('label', {}, [ enabled, ' ', _('Enforce quota') ]) ]),
		dnsPanel(network, state),
		E('div', { class: 'right' }, [
			button(_('Cancel'), () => ui.hideModal()), ' ',
			button(_('Reset counter'), () => {
				ui.showModal(_('Reset quota counter'), [
					E('p', {}, [ _('Reset the current usage for %s?').format(network) ]),
					button(_('Cancel'), () => editQuota(network, state)),
					' ', action(_('Reset counter'), () => request.reset(network, 'confirm'))
				]);
			}, 'cbi-button-remove'), ' ',
			action(_('Save & Apply'), () => {
				if (state.enabled === '0' && enabled.checked &&
					!window.confirm(_('Enabling this quota blocks router DNS. Have clients switched to external DNS?')))
					return false;
				return request.set(network, fields.amountInput.value, fields.unitInput.value, enabled.checked ? '1' : '0');
			})
		])
	]);
}

function selectNetwork(id, names, devices, selected) {
	return E('select', { id, style: 'max-width:100%' }, names.map(name =>
		E('option', { value: name, selected: name === selected ? '' : null },
			[ devices[name] ? '%s (%s)'.format(name, devices[name]) : name ])));
}

function addFields(config, names) {
	const network = selectNetwork('quota-network', names, config.devices);
	const fields = limitFields('new-quota-limit');
	const dns = E('input', { type: 'checkbox' });
	const resetDns = () => { dns.checked = false; };
	const settings = E('div', {}, [ dnsPanel(network.value, null, resetDns) ]);
	network.onchange = () => {
		dns.checked = false;
		settings.replaceChildren(dnsPanel(network.value, null, resetDns));
	};
	return [
		E('p', {}, [ E('label', { for: 'quota-network' }, [ _('Network') ]), ' ', network ]),
		E('p', {}, [ E('label', { for: 'new-quota-limit' }, [ _('Monthly limit') ]), ' ', fields.amountInput, ' ', fields.unitInput ]),
		settings,
		E('p', {}, [ _('Adding a quota blocks router DNS. Verify client DNS first.') ]),
		E('p', {}, [ E('label', {}, [ dns, ' ', _('Clients on this network use external DNS.') ]) ]),
		action(_('Add quota'), () => {
			if (!dns.checked)
				throw new Error(errorText('dns_required'));
			return request.add(network.value, fields.amountInput.value, fields.unitInput.value);
		})
	];
}

function setupView(config, day) {
	const section = E('section', { class: 'cbi-section' }, [ E('h3', {}, [ _('Set up quotas') ]) ]);
	const uplinks = config.uplinks || [];
	if (!config.firewallReady)
		section.appendChild(E('p', {}, [ errorText('incompatible_firewall') ]));
	if (!uplinks.length)
		section.appendChild(E('p', {}, [ _('No supported network with a default route is available.') ]));
	if (!config.firewallReady || !uplinks.length)
		return section;
	const uplink = selectNetwork('quota-uplink', uplinks, config.devices, config.wan);
	section.append(
		E('p', {}, [ E('label', { for: 'quota-uplink' }, [ _('Internet uplink') ]), ' ', uplink ]),
		E('p', {}, [ E('label', { for: 'quota-renewal-day' }, [ _('Monthly renewal day') ]), ' ', day ]),
		action(_('Save uplink and continue'), () => request.setup(uplink.value, day.value), () => {
			const networks = Object.keys(config.devices).filter(name =>
				config.devices[name] !== config.devices[uplink.value] && !uplinks.includes(name));
			section.replaceChildren(
				E('h3', {}, [ _('Add your first quota') ]),
				E('p', {}, [ _('Internet uplink: %s').format(uplink.value) ]),
				...(networks.length ? addFields(config, networks) : [ E('p', {}, [ _('Create a routed local network in OpenWrt first.') ]) ])
			);
		})
	);
	return section;
}

function quotaTable(config, states) {
	const health = { active: _('Active'), exhausted: _('Quota reached'), paused: _('Paused'), disabled: _('Disabled') };
	const profiles = new Map(config.profiles.map((name, index) => [ name, states[index] ]));
	const bindings = new Map(config.profiles.map(name => [ config.devices[name], name ]));
	const names = Array.from(new Set([ ...config.profiles, ...config.networks ]));
	const columns = [ _('Network'), _('Used / Limit'), _('Remaining'), _('Status') ];
	const table = E('table', { class: 'table cbi-section-table', 'aria-label': _('Network quotas'), style: 'table-layout:fixed;overflow-wrap:anywhere' }, [
		E('thead', {}, [ E('tr', { class: 'tr table-titles' }, columns.map(label =>
			E('th', { class: 'th', scope: 'col' }, [ label ]))) ])
	]);
	const rows = names.map(name => {
		const state = profiles.get(name);
		const device = config.devices[name];
		const alias = device && bindings.get(device);
		let usage = '—', remaining = '—', status = [ alias ? _('Shares %s').format(alias) : _('No quota') ];
		if (state && state.ok) {
			const limit = Number(state.mb) * 1000000;
			const used = Number(state.used);
			const percentage = Math.min(100, 100 * used / limit);
			usage = E('div', {}, [
				E('div', {}, [ amount(used), ' / ', amount(limit) ]),
				E('progress', { max: 100, value: percentage, style: 'width:100%', 'aria-label': _('Usage for %s').format(name) }, []),
				E('small', {}, [ percentage.toFixed(1) + '%' ])
			]);
			remaining = state.enabled === '1' ? amount(state.health === 'exhausted' ? 0 : Math.max(0, limit - used)) : _('Unlimited');
			status = [ E('div', {}, [ health[state.health] || state.health ]), button(_('Edit'), () => editQuota(name, state)) ];
		} else if (state) {
			status = [ _('Unavailable'), E('div', {}, [ errorText(state.error) ]) ];
		}
		return E('tr', { class: 'tr' }, [
			E('th', { class: 'td', scope: 'row' }, [ name, device ? E('div', {}, [ E('small', {}, [ device ]) ]) : '' ]),
			E('td', { class: 'td' }, [ usage ]),
			E('td', { class: 'td' }, [ remaining ]),
			E('td', { class: 'td' }, status)
		]);
	});
	table.appendChild(E('tbody', {}, rows));
	return table;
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
		if (!config.profiles.length) {
			page.appendChild(setupView(config, day));
			return page;
		}
		page.append(E('section', { class: 'cbi-section' }, [
			E('p', {}, [ _('Internet uplink: %s').format(config.wan) ]),
			E('p', {}, [ E('label', { for: 'quota-renewal-day' }, [ _('Monthly renewal day') ]), ' ', day, ' ',
				action(_('Save renewal day'), () => request.schedule(day.value)) ]),
			config.firewallReady ? '' : E('p', {}, [ errorText('incompatible_firewall') ])
		]), quotaTable(config, states));
		const usedDevices = new Set([ config.devices[config.wan], ...config.profiles.map(name => config.devices[name]) ]);
		const available = config.networks.filter(name => !config.profiles.includes(name)
			&& !usedDevices.has(config.devices[name]) && !(config.uplinks || []).includes(name));
		if (available.length && config.firewallReady) {
			page.appendChild(E('section', { class: 'cbi-section' }, [
				button(_('Add network quota'), () => ui.showModal(_('Add network quota'), [
					...addFields(config, available), ' ', button(_('Cancel'), () => ui.hideModal())
				]))
			]));
		}
		return page;
	},

	handleSaveApply: null, handleSave: null, handleReset: null
});
